import { describe, expect, it } from "vitest";
import {
  INVALID_PLAN_FIXTURES,
  VALID_FEASIBLE_PLAN,
  buildAuthoritativeScenarioState,
  verifyCandidatePlan,
} from "@/lib/verifier";
import type { CandidateDeliveryPlan } from "@/lib/verifier";

const FIXED_TIMESTAMP = "2026-12-10T12:25:00Z";

describe("PlanGuard Deterministic Verifier", () => {
  it("accepts a feasible candidate plan that satisfies every hard constraint", () => {
    const result = verifyCandidatePlan(VALID_FEASIBLE_PLAN, {
      verifiedAt: FIXED_TIMESTAMP,
    });

    expect(result.accepted).toBe(true);
    expect(result.violations).toHaveLength(0);
    expect(result.checks).toHaveLength(9);
    expect(result.checks.every((c) => c.status === "passed")).toBe(true);
    expect(result.verifiedAt).toBe(FIXED_TIMESTAMP);
    expect(result.verificationId).toMatch(/^PGV-[0-9A-F]{8}$/);
  });

  it("is purely deterministic across repeated evaluations of the same plan", () => {
    const first = verifyCandidatePlan(VALID_FEASIBLE_PLAN, {
      verifiedAt: FIXED_TIMESTAMP,
    });
    const second = verifyCandidatePlan(VALID_FEASIBLE_PLAN, {
      verifiedAt: FIXED_TIMESTAMP,
    });

    expect(first).toEqual(second);
  });

  it("rejects vehicle capacity exceeded even when planner claims valid and under-reports weight", () => {
    const result = verifyCandidatePlan(
      INVALID_PLAN_FIXTURES.capacity_exceeded.plan,
      { verifiedAt: FIXED_TIMESTAMP }
    );

    expect(result.accepted).toBe(false);
    expect(result.violations.some((v) => v.code === "VEHICLE_CAPACITY_EXCEEDED")).toBe(
      true
    );
    expect(
      result.checks.find((c) => c.ruleCode === "VEHICLE_CAPACITY")?.status
    ).toBe("failed");
  });

  it("rejects insufficient warehouse inventory (single leg and cumulative conservation)", () => {
    const singleLegResult = verifyCandidatePlan(
      INVALID_PLAN_FIXTURES.insufficient_inventory.plan,
      { verifiedAt: FIXED_TIMESTAMP }
    );

    expect(singleLegResult.accepted).toBe(false);
    expect(
      singleLegResult.violations.some(
        (v) => v.code === "INSUFFICIENT_WAREHOUSE_INVENTORY"
      )
    ).toBe(true);

    // Cumulative conservation across two legs from WH-01 (1,850 cases available)
    const cumulativePlan: CandidateDeliveryPlan = {
      planId: "PLN-CUMULATIVE-STOCK",
      scenarioId: "scn-river-basin-flood-2026",
      label: "Cumulative Over-Allocation",
      legs: [
        {
          legId: "LEG-A",
          requestId: "REQ-2041",
          warehouseId: "wh-01",
          destinationId: "loc-01",
          vehicleId: "veh-02",
          routeSegmentIds: ["seg-amphibious-channel-west"],
          departureOffsetMinutes: 0,
          cargo: [
            {
              category: "potable_water",
              label: "Potable Water Cases",
              quantity: 1000,
              unit: "cases",
            },
          ],
        },
        {
          legId: "LEG-B",
          requestId: "REQ-2044",
          warehouseId: "wh-01",
          destinationId: "loc-04",
          vehicleId: "veh-05",
          routeSegmentIds: ["seg-north-ridge-spur"],
          departureOffsetMinutes: 0,
          cargo: [
            {
              category: "potable_water",
              label: "Potable Water Cases",
              quantity: 950,
              unit: "cases",
            },
          ],
        },
      ],
    };

    const cumulativeResult = verifyCandidatePlan(cumulativePlan, {
      verifiedAt: FIXED_TIMESTAMP,
    });
    expect(cumulativeResult.accepted).toBe(false);
    expect(
      cumulativeResult.violations.some(
        (v) => v.code === "INSUFFICIENT_WAREHOUSE_INVENTORY"
      )
    ).toBe(true);
  });

  it("rejects plans routing across a closed bridge", () => {
    const result = verifyCandidatePlan(INVALID_PLAN_FIXTURES.closed_bridge.plan, {
      verifiedAt: FIXED_TIMESTAMP,
    });

    expect(result.accepted).toBe(false);
    expect(
      result.violations.some((v) => v.code === "ROAD_OR_BRIDGE_CLOSED")
    ).toBe(true);
    expect(
      result.checks.find((c) => c.ruleCode === "ROAD_CLOSURES")?.status
    ).toBe("failed");
  });

  it("rejects overlapping vehicle deliveries (double-booking)", () => {
    const result = verifyCandidatePlan(
      INVALID_PLAN_FIXTURES.overlapping_deliveries.plan,
      { verifiedAt: FIXED_TIMESTAMP }
    );

    expect(result.accepted).toBe(false);
    expect(
      result.violations.some((v) => v.code === "VEHICLE_DOUBLE_BOOKED")
    ).toBe(true);
    expect(
      result.checks.find((c) => c.ruleCode === "NO_DOUBLE_BOOKING")?.status
    ).toBe("failed");
  });

  it("rejects unavailable vehicle assignment (maintenance or already en route)", () => {
    const result = verifyCandidatePlan(
      INVALID_PLAN_FIXTURES.unavailable_vehicle.plan,
      { verifiedAt: FIXED_TIMESTAMP }
    );

    expect(result.accepted).toBe(false);
    expect(result.violations.some((v) => v.code === "VEHICLE_UNAVAILABLE")).toBe(
      true
    );
  });

  it("rejects invalid destination, warehouse, and vehicle references", () => {
    const dstResult = verifyCandidatePlan(
      INVALID_PLAN_FIXTURES.invalid_destination.plan,
      { verifiedAt: FIXED_TIMESTAMP }
    );

    expect(dstResult.accepted).toBe(false);
    expect(
      dstResult.violations.some((v) => v.code === "INVALID_DESTINATION_REF")
    ).toBe(true);

    const badRefsPlan: CandidateDeliveryPlan = {
      planId: "PLN-BAD-REFS",
      scenarioId: "scn-river-basin-flood-2026",
      label: "Invalid Warehouse & Vehicle",
      legs: [
        {
          legId: "LEG-BAD",
          requestId: "REQ-2041",
          warehouseId: "wh-99",
          destinationId: "loc-01",
          vehicleId: "veh-99",
          routeSegmentIds: ["seg-amphibious-channel-west"],
          departureOffsetMinutes: 0,
          cargo: [
            {
              category: "potable_water",
              label: "Potable Water Cases",
              quantity: 10,
              unit: "cases",
            },
          ],
        },
      ],
    };

    const refResult = verifyCandidatePlan(badRefsPlan, {
      verifiedAt: FIXED_TIMESTAMP,
    });
    expect(refResult.accepted).toBe(false);
    expect(refResult.violations.some((v) => v.code === "INVALID_WAREHOUSE_REF")).toBe(
      true
    );
    expect(refResult.violations.some((v) => v.code === "INVALID_VEHICLE_REF")).toBe(
      true
    );
  });

  it("rejects disconnected routes, incompatible supplies, and flood-unfeasible vehicles", () => {
    const complexBadPlan: CandidateDeliveryPlan = {
      planId: "PLN-MULTI-VIOLATION",
      scenarioId: "scn-river-basin-flood-2026",
      label: "Multiple Simultaneous Violations",
      plannerClaimedValid: true,
      legs: [
        {
          legId: "LEG-MULTI-01",
          requestId: "REQ-2041",
          warehouseId: "wh-01",
          destinationId: "loc-01",
          // veh-04 is available but NOT floodFordingCapable, and loc-01 needs boat/amphibious
          vehicleId: "veh-04",
          // seg-north-ridge-spur goes to loc-04, not loc-01 -> ROUTE_DISCONNECTED
          routeSegmentIds: ["seg-north-ridge-spur"],
          departureOffsetMinutes: 105, // 105 + 22 = 127m > 120m window
          cargo: [
            // power_comms is NOT requested by REQ-2041 -> SUPPLY_INCOMPATIBLE_WITH_DESTINATION
            {
              category: "power_comms",
              label: "Generators",
              quantity: 2,
              unit: "units",
            },
          ],
        },
      ],
    };

    const result = verifyCandidatePlan(complexBadPlan, {
      verifiedAt: FIXED_TIMESTAMP,
      scenarioState: buildAuthoritativeScenarioState(),
    });

    const codes = new Set(result.violations.map((v) => v.code));
    expect(result.accepted).toBe(false);
    expect(codes.has("ROUTE_DISCONNECTED")).toBe(true);
    expect(codes.has("SUPPLY_INCOMPATIBLE_WITH_DESTINATION")).toBe(true);
    expect(codes.has("DELIVERY_UNFEASIBLE")).toBe(true);
    expect(result.violations.length).toBeGreaterThanOrEqual(3);
  });

  it("independently rejects non-flood-capable vehicles on 35 cm segments under SEVERE_CREST even when planner claims valid", () => {
    const baseState = buildAuthoritativeScenarioState();
    const candidatePlan: CandidateDeliveryPlan = {
      planId: "PLN-WEATHER-TEST",
      scenarioId: "scn-river-basin-flood-2026",
      label: "Non-flood-capable vehicle on 35 cm arterial",
      plannerClaimedValid: true,
      legs: [
        {
          legId: "LEG-W1",
          requestId: "REQ-2046",
          warehouseId: "wh-02",
          destinationId: "loc-06",
          vehicleId: "veh-04", // floodFordingCapable: false
          routeSegmentIds: ["seg-delta-market-arterial"], // 35 cm
          departureOffsetMinutes: 0,
          cargo: [
            {
              category: "potable_water",
              label: "Potable Water Cases",
              quantity: 100,
              unit: "cases",
            },
          ],
        },
      ],
    };

    // Under SEVERE_CREST (35 cm threshold), PlanGuard must reject veh-04
    const severeResult = verifyCandidatePlan(candidatePlan, {
      verifiedAt: FIXED_TIMESTAMP,
      scenarioState: {
        ...baseState,
        weatherSeverity: {
          ...baseState.weatherSeverity!,
          floodSeverityLevel: "SEVERE_CREST",
        },
      },
    });
    expect(severeResult.accepted).toBe(false);
    expect(
      severeResult.violations.some((v) => v.code === "DELIVERY_UNFEASIBLE")
    ).toBe(true);

    // Under MODERATE (80 cm threshold), the same plan is accepted
    const moderateResult = verifyCandidatePlan(candidatePlan, {
      verifiedAt: FIXED_TIMESTAMP,
      scenarioState: {
        ...baseState,
        weatherSeverity: {
          ...baseState.weatherSeverity!,
          floodSeverityLevel: "MODERATE",
        },
      },
    });
    expect(moderateResult.accepted).toBe(true);
  });
});
