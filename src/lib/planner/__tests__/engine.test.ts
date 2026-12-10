import { describe, expect, it } from "vitest";
import {
  findShortestOpenRoute,
  generateDeterministicDispatchPlan,
  sortRequestsByPriority,
} from "@/lib/planner";
import {
  INVALID_PLAN_FIXTURES,
  buildAuthoritativeScenarioState,
  verifyCandidatePlan,
} from "@/lib/verifier";

const FIXED_TS = "2026-12-10T12:30:00Z";

describe("Deterministic Dispatch Planner", () => {
  it("prioritizes critical medical and life-safety requests before high and moderate requests", () => {
    const state = buildAuthoritativeScenarioState();
    const sorted = sortRequestsByPriority(state.requests);

    const firstThreeUrgencies = sorted.slice(0, 3).map((r) => r.urgency);
    expect(firstThreeUrgencies).toEqual(["critical", "critical", "critical"]);
    expect(sorted[sorted.length - 1].urgency).toBe("moderate");
  });

  it("generates a valid candidate plan that passes PlanGuard verification", () => {
    const result = generateDeterministicDispatchPlan({ verifiedAt: FIXED_TS });

    expect(result.totalPlannedDeliveries).toBeGreaterThan(0);
    expect(result.verification.accepted).toBe(true);
    expect(result.verification.violations).toHaveLength(0);
    expect(result.assignedVehicles.length).toBe(result.plan.legs.length);
  });

  it("never over-allocates warehouse inventory across all planned legs", () => {
    const state = buildAuthoritativeScenarioState();
    const result = generateDeterministicDispatchPlan({
      scenarioState: state,
      verifiedAt: FIXED_TS,
    });

    const availableByWh = new Map<string, Map<string, number>>();
    for (const wh of state.warehouses) {
      const m = new Map<string, number>();
      for (const item of wh.inventory) {
        m.set(item.category, item.quantity);
      }
      availableByWh.set(wh.id, m);
    }

    const allocatedByWh = new Map<string, Map<string, number>>();
    for (const leg of result.plan.legs) {
      const whAlloc = allocatedByWh.get(leg.warehouseId) ?? new Map<string, number>();
      for (const item of leg.cargo) {
        whAlloc.set(item.category, (whAlloc.get(item.category) ?? 0) + item.quantity);
      }
      allocatedByWh.set(leg.warehouseId, whAlloc);
    }

    for (const [whId, allocMap] of allocatedByWh.entries()) {
      const stockMap = availableByWh.get(whId)!;
      for (const [cat, qty] of allocMap.entries()) {
        expect(qty).toBeLessThanOrEqual(stockMap.get(cat) ?? 0);
      }
    }
  });

  it("respects vehicle payload capacity limits on every planned leg", () => {
    const state = buildAuthoritativeScenarioState();
    const result = generateDeterministicDispatchPlan({
      scenarioState: state,
      verifiedAt: FIXED_TS,
    });

    for (const assignment of result.assignedVehicles) {
      expect(assignment.payloadKg).toBeGreaterThan(0);
      expect(assignment.payloadKg).toBeLessThanOrEqual(assignment.maxCapacityKg);
    }
  });

  it("avoids closed road segments in Dijkstra routing and planner legs", () => {
    const state = buildAuthoritativeScenarioState();

    // Direct query to closed East Causeway Bridge destination (loc-03) must return null
    const closedRoute = findShortestOpenRoute(
      "wh-02",
      "loc-03",
      state.routeSegments,
      true
    );
    expect(closedRoute).toBeNull();

    const result = generateDeterministicDispatchPlan({
      scenarioState: state,
      verifiedAt: FIXED_TS,
    });

    const closedSegmentIds = new Set(
      state.routeSegments.filter((s) => s.isClosed).map((s) => s.id)
    );
    for (const leg of result.plan.legs) {
      for (const segId of leg.routeSegmentIds) {
        expect(closedSegmentIds.has(segId)).toBe(false);
      }
    }

    // REQ-2043 (loc-03) should be reported in unmetDemand due to closed bridge
    expect(result.unmetDemand.some((u) => u.requestId === "REQ-2043")).toBe(true);
  });

  it("produces identical deterministic output for identical inputs", () => {
    const first = generateDeterministicDispatchPlan({ verifiedAt: FIXED_TS });
    const second = generateDeterministicDispatchPlan({ verifiedAt: FIXED_TS });

    expect(first.plan).toEqual(second.plan);
    expect(first.verification).toEqual(second.verification);
    expect(first.assignedVehicles).toEqual(second.assignedVehicles);
    expect(first.warehouseAllocations).toEqual(second.warehouseAllocations);
    expect(first.unmetDemand).toEqual(second.unmetDemand);
  });

  it("still rejects invalid candidate plans via PlanGuard", () => {
    const closedBridgeVerification = verifyCandidatePlan(
      INVALID_PLAN_FIXTURES.closed_bridge.plan,
      { verifiedAt: FIXED_TS }
    );
    expect(closedBridgeVerification.accepted).toBe(false);
    expect(
      closedBridgeVerification.violations.some(
        (v) => v.code === "ROAD_OR_BRIDGE_CLOSED"
      )
    ).toBe(true);
  });
});
