import { describe, expect, it } from "vitest";
import { SIMULATED_WEATHER_SEVERITY } from "@/lib/data";
import { generateDeterministicDispatchPlan } from "@/lib/planner";
import {
  runFleetSpecialist,
  runHazardSpecialist,
  runReliefCoordinationSwarm,
  runRoutingSpecialist,
  runSupplySpecialist,
} from "@/lib/swarm";
import {
  INVALID_PLAN_FIXTURES,
  buildAuthoritativeScenarioState,
  verifyCandidatePlan,
} from "@/lib/verifier";

const FIXED_TS = "2026-12-10T14:40:00Z";

describe("Logistics Swarm Specialists & Relief Coordination Orchestrator", () => {
  it("Hazard Specialist identifies closed corridors and flood-restricted locations", () => {
    const state = buildAuthoritativeScenarioState();
    const hazard = runHazardSpecialist(state);

    expect(hazard.closedSegmentIds).toContain("seg-east-causeway-bridge");
    expect(hazard.floodRestrictedLocationIds.length).toBeGreaterThan(0);
    expect(hazard.trace.status).toBe("PARTIAL");
    expect(hazard.trace.rejectedItems.length).toBeGreaterThan(0);
  });

  it("Supply Specialist detects stock shortages when demand exceeds warehouse inventory", () => {
    const state = buildAuthoritativeScenarioState();
    // Inject extreme water demand exceeding aggregate warehouse stock
    const shortageState = {
      ...state,
      requests: [
        ...state.requests,
        {
          ...state.requests[0],
          id: "REQ-SHORTAGE-TEST",
          requestedSupplies: [
            {
              category: "potable_water" as const,
              label: "Potable Water Cases",
              quantity: 9500,
              unit: "cases",
            },
          ],
        },
      ],
    };

    const supply = runSupplySpecialist(shortageState);
    expect(supply.shortageCategories).toContain("potable_water");
    expect(supply.trace.status).toBe("PARTIAL");
    expect(supply.trace.rejectedItems.length).toBeGreaterThan(0);
  });

  it("Fleet Specialist clears available/staging vehicles and rejects unavailable units", () => {
    const state = buildAuthoritativeScenarioState();
    const fleet = runFleetSpecialist(state);

    expect(fleet.eligibleVehicles.length).toBe(3); // veh-02, veh-04, veh-05
    expect(fleet.rejectedVehicles.length).toBe(3); // veh-01, veh-03 (en_route_sim), veh-06 (maintenance)
    expect(
      fleet.rejectedVehicles.some((r) => r.vehicle.id === "veh-06")
    ).toBe(true);
    expect(fleet.trace.status).toBe("PARTIAL");
  });

  it("Routing Specialist computes open Dijkstra routes and flags closed-corridor unreachable destinations", () => {
    const state = buildAuthoritativeScenarioState();
    const hazard = runHazardSpecialist(state);
    const fleet = runFleetSpecialist(state);
    const routing = runRoutingSpecialist(state, hazard, fleet);

    expect(routing.safeRoutes.length).toBeGreaterThan(0);
    expect(
      routing.unreachableDestinations.some((u) => u.location.id === "loc-03")
    ).toBe(true);
    for (const safe of routing.safeRoutes) {
      expect(safe.route.segmentIds).not.toContain("seg-east-causeway-bridge");
    }
  });

  it("Orchestrator coordinates all 4 specialists, executes planner, and passes independent PlanGuard verification", () => {
    const swarm = runReliefCoordinationSwarm({ verifiedAt: FIXED_TS });

    expect(swarm.specialistTraces).toHaveLength(5);
    expect(swarm.specialistTraces.map((t) => t.specialistId)).toEqual([
      "hazard",
      "supply",
      "fleet",
      "routing",
      "orchestrator",
    ]);
    expect(swarm.plannerResult.verification.accepted).toBe(true);
    expect(swarm.plannerResult.verification.violations).toHaveLength(0);
    expect(swarm.explanation).toContain("PlanGuard");
  });

  it("still rejects invalid candidate plans via independent PlanGuard verifier", () => {
    const invalidCheck = verifyCandidatePlan(
      INVALID_PLAN_FIXTURES.closed_bridge.plan,
      { verifiedAt: FIXED_TS }
    );
    expect(invalidCheck.accepted).toBe(false);
    expect(
      invalidCheck.violations.some((v) => v.code === "ROAD_OR_BRIDGE_CLOSED")
    ).toBe(true);
  });

  it("never assigns vehicles rejected by Fleet Specialist or segments closed by Hazard Specialist", () => {
    const swarm = runReliefCoordinationSwarm({ verifiedAt: FIXED_TS });
    const rejectedVehicleIds = new Set(
      swarm.fleetAssessment.rejectedVehicles.map((r) => r.vehicle.id)
    );
    const closedSegmentIds = new Set(swarm.hazardAssessment.closedSegmentIds);

    for (const leg of swarm.plannerResult.plan.legs) {
      expect(rejectedVehicleIds.has(leg.vehicleId)).toBe(false);
      for (const segId of leg.routeSegmentIds) {
        expect(closedSegmentIds.has(segId)).toBe(false);
      }
    }
  });

  it("preserves standalone deterministic planner behavior when specialist inputs are omitted", () => {
    const standalone = generateDeterministicDispatchPlan({
      verifiedAt: FIXED_TS,
    });
    expect(standalone.verification.accepted).toBe(true);
    expect(standalone.totalPlannedDeliveries).toBeGreaterThan(0);
  });

  it("produces different hazard assessments for MODERATE vs SEVERE_CREST and blocks non-flood-capable vehicles on restricted routes", () => {
    const state = buildAuthoritativeScenarioState();
    const moderateHazard = runHazardSpecialist(state, {
      ...SIMULATED_WEATHER_SEVERITY,
      floodSeverityLevel: "MODERATE",
      riverCrestMeters: 0.5,
    });
    const severeHazard = runHazardSpecialist(state, {
      ...SIMULATED_WEATHER_SEVERITY,
      floodSeverityLevel: "SEVERE_CREST",
      riverCrestMeters: 1.4,
    });

    expect(moderateHazard.floodDepthThresholdCm).toBe(80);
    expect(severeHazard.floodDepthThresholdCm).toBe(35);
    expect(moderateHazard.floodRestrictedSegmentIds).not.toContain(
      "seg-delta-market-arterial"
    );
    expect(severeHazard.floodRestrictedSegmentIds).toContain(
      "seg-delta-market-arterial"
    );

    // Under SEVERE_CREST, non-flood-capable veh-04 cannot be assigned to seg-delta-market-arterial
    const severeSwarm = runReliefCoordinationSwarm({
      scenarioState: state,
      weatherSeverity: {
        ...SIMULATED_WEATHER_SEVERITY,
        floodSeverityLevel: "SEVERE_CREST",
      },
      verifiedAt: FIXED_TS,
    });

    const deltaLeg = severeSwarm.plannerResult.plan.legs.find((l) =>
      l.routeSegmentIds.includes("seg-delta-market-arterial")
    );
    if (deltaLeg) {
      expect(deltaLeg.vehicleId).not.toBe("veh-04");
    }
    expect(severeSwarm.plannerResult.verification.accepted).toBe(true);
  });
});
