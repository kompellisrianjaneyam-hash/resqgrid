import { describe, expect, it } from "vitest";
import {
  applyDisruptionEvent,
  createInitialSimulationSnapshot,
  generateSimulationInitialPlan,
  runStabilityAwareReplan,
} from "@/lib/simulation";
import { verifyCandidatePlan } from "@/lib/verifier";

const FIXED_TS = "2026-12-10T12:35:00Z";

describe("Disaster Disruption Simulation & Stability-Aware Replanning", () => {
  it("invalidates closed-bridge route on EAST_CAUSEWAY_BRIDGE_CLOSED, preserves unaffected legs, and passes PlanGuard", () => {
    const base = generateSimulationInitialPlan(
      createInitialSimulationSnapshot(),
      FIXED_TS
    );
    expect(base.initialPlanResult?.verification.accepted).toBe(true);

    // Confirm initial plan used East Causeway Bridge for REQ-2043
    const initialBridgeLeg = base.initialPlanResult?.plan.legs.find((l) =>
      l.routeSegmentIds.includes("seg-east-causeway-bridge")
    );
    expect(initialBridgeLeg).toBeDefined();

    // Trigger bridge closure
    const disrupted = applyDisruptionEvent(
      base,
      "EAST_CAUSEWAY_BRIDGE_CLOSED",
      FIXED_TS
    );

    // Old plan must now fail independent PlanGuard verification
    const staleCheck = verifyCandidatePlan(base.initialPlanResult!.plan, {
      scenarioState: disrupted.scenarioState,
      verifiedAt: FIXED_TS,
    });
    expect(staleCheck.accepted).toBe(false);
    expect(
      staleCheck.violations.some((v) => v.code === "ROAD_OR_BRIDGE_CLOSED")
    ).toBe(true);

    // Run minimal-disruption repair
    const replanned = runStabilityAwareReplan(disrupted, {
      verifiedAt: FIXED_TS,
    });

    expect(replanned.replanMode).toBe("MINIMAL_REPAIR");
    expect(replanned.currentPlanResult?.verification.accepted).toBe(true);
    expect(replanned.lastStability?.preservedAssignments).toBeGreaterThan(0);
    expect(replanned.lastStability?.preservedPct).toBeGreaterThan(0);

    // Revised plan must never use the closed bridge
    for (const leg of replanned.currentPlanResult!.plan.legs) {
      expect(leg.routeSegmentIds).not.toContain("seg-east-causeway-bridge");
    }
  });

  it("triggers reassignment on VEHICLE_BREAKDOWN and never preserves broken vehicle", () => {
    const base = generateSimulationInitialPlan(
      createInitialSimulationSnapshot(),
      FIXED_TS
    );
    const targetVehicleId = base.initialPlanResult!.plan.legs[0].vehicleId;

    const broken = applyDisruptionEvent(
      base,
      "VEHICLE_BREAKDOWN",
      FIXED_TS,
      targetVehicleId
    );
    const replanned = runStabilityAwareReplan(broken, { verifiedAt: FIXED_TS });

    expect(replanned.currentPlanResult?.verification.accepted).toBe(true);
    for (const leg of replanned.currentPlanResult!.plan.legs) {
      expect(leg.vehicleId).not.toBe(targetVehicleId);
    }
  });

  it("prioritizes NEW_CRITICAL_MEDICAL_REQUEST while preserving unaffected assignments", () => {
    const base = generateSimulationInitialPlan(
      createInitialSimulationSnapshot(),
      FIXED_TS
    );
    const withSurge = applyDisruptionEvent(
      base,
      "NEW_CRITICAL_MEDICAL_REQUEST",
      FIXED_TS
    );
    const replanned = runStabilityAwareReplan(withSurge, {
      verifiedAt: FIXED_TS,
    });

    expect(replanned.currentPlanResult?.verification.accepted).toBe(true);
    expect(
      replanned.currentPlanResult?.plan.legs.some(
        (l) => l.requestId === "REQ-2050"
      )
    ).toBe(true);
    expect(replanned.lastStability?.preservedAssignments).toBeGreaterThan(0);
    expect(replanned.lastStability?.newlyAssignedDeliveries).toBeGreaterThanOrEqual(
      1
    );
  });

  it("supports full deterministic planner fallback when minimal repair is bypassed or fails", () => {
    const base = generateSimulationInitialPlan(
      createInitialSimulationSnapshot(),
      FIXED_TS
    );
    const disrupted = applyDisruptionEvent(
      base,
      "EAST_CAUSEWAY_BRIDGE_CLOSED",
      FIXED_TS
    );
    const fallback = runStabilityAwareReplan(disrupted, {
      verifiedAt: FIXED_TS,
      forceFullFallback: true,
    });

    expect(fallback.usedFallbackPlanner).toBe(true);
    expect(fallback.replanMode).toBe("FULL_FALLBACK");
    expect(fallback.currentPlanResult?.verification.accepted).toBe(true);
  });

  it("produces identical deterministic simulation and replanning results for identical scenarios", () => {
    const runScenario = () => {
      let s = generateSimulationInitialPlan(
        createInitialSimulationSnapshot(),
        FIXED_TS
      );
      s = applyDisruptionEvent(s, "EAST_CAUSEWAY_BRIDGE_CLOSED", FIXED_TS);
      s = applyDisruptionEvent(s, "NEW_CRITICAL_MEDICAL_REQUEST", FIXED_TS);
      return runStabilityAwareReplan(s, { verifiedAt: FIXED_TS });
    };

    const runA = runScenario();
    const runB = runScenario();

    expect(runA.currentPlanResult?.plan).toEqual(runB.currentPlanResult?.plan);
    expect(runA.currentPlanResult?.verification).toEqual(
      runB.currentPlanResult?.verification
    );
    expect(runA.lastStability).toEqual(runB.lastStability);
    expect(runA.comparisons).toEqual(runB.comparisons);
  });

  it("preserves non-flood-capable leg under MODERATE and HIGH but removes/reassigns it when weather escalates to SEVERE_CREST", () => {
    const initialSnapshot = createInitialSimulationSnapshot();
    const moderateSnapshot = {
      ...initialSnapshot,
      scenarioState: {
        ...initialSnapshot.scenarioState,
        weatherSeverity: {
          ...initialSnapshot.scenarioState.weatherSeverity!,
          floodSeverityLevel: "MODERATE" as const,
          riverCrestMeters: 0.5,
        },
      },
    };

    const baseModerate = generateSimulationInitialPlan(moderateSnapshot, FIXED_TS);
    const deltaLegModerate = baseModerate.initialPlanResult?.plan.legs.find((l) =>
      l.routeSegmentIds.includes("seg-delta-market-arterial")
    );
    expect(deltaLegModerate).toBeDefined();
    expect(deltaLegModerate?.vehicleId).toBe("veh-04");

    // Under HIGH (45 cm threshold), seg-delta-market-arterial (35 cm) is still preserved for veh-04
    const highSnapshot = {
      ...baseModerate,
      scenarioState: {
        ...baseModerate.scenarioState,
        weatherSeverity: {
          ...baseModerate.scenarioState.weatherSeverity!,
          floodSeverityLevel: "HIGH" as const,
          riverCrestMeters: 0.9,
        },
      },
    };
    const replannedHigh = runStabilityAwareReplan(highSnapshot, {
      verifiedAt: FIXED_TS,
    });
    expect(replannedHigh.currentPlanResult?.verification.accepted).toBe(true);
    const deltaLegHigh = replannedHigh.currentPlanResult?.plan.legs.find((l) =>
      l.routeSegmentIds.includes("seg-delta-market-arterial")
    );
    expect(deltaLegHigh?.vehicleId).toBe("veh-04");

    // Escalate to SEVERE_CREST (35 cm threshold): veh-04 on 35 cm arterial MUST NOT be preserved
    const severeSnapshot = {
      ...replannedHigh,
      scenarioState: {
        ...replannedHigh.scenarioState,
        weatherSeverity: {
          ...replannedHigh.scenarioState.weatherSeverity!,
          floodSeverityLevel: "SEVERE_CREST" as const,
          riverCrestMeters: 1.4,
        },
      },
    };
    const replannedSevere = runStabilityAwareReplan(severeSnapshot, {
      verifiedAt: FIXED_TS,
    });
    expect(replannedSevere.currentPlanResult?.verification.accepted).toBe(true);
    const deltaLegSevere = replannedSevere.currentPlanResult?.plan.legs.find((l) =>
      l.routeSegmentIds.includes("seg-delta-market-arterial")
    );
    if (deltaLegSevere) {
      expect(deltaLegSevere.vehicleId).not.toBe("veh-04");
    }
  });
});
