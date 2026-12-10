import type { EmergencyRequest, UrgencyLevel } from "@/lib/types";
import {
  buildAuthoritativeScenarioState,
  getFloodDepthThresholdCm,
  verifyCandidatePlan,
} from "@/lib/verifier";
import type {
  CandidateDeliveryPlan,
  PlannedDispatchLeg,
} from "@/lib/verifier";
import {
  cloneInventoryLedger,
  packCargoForLeg,
  selectBestFeasibleCandidate,
} from "./allocation";
import type {
  CriticalDemandCoverage,
  DispatchPlannerResult,
  PlannedRouteDetail,
  PlannerRunOptions,
  UnmetDemandItem,
  VehicleAssignmentSummary,
  WarehouseAllocationSummary,
} from "./types";

const URGENCY_RANK: Record<UrgencyLevel, number> = {
  critical: 0,
  high: 1,
  moderate: 2,
};

function requestPriorityScore(req: EmergencyRequest): number {
  const hasMedical = req.requestedSupplies.some(
    (s) => s.category === "medical_kits"
  );
  const hasWater = req.requestedSupplies.some(
    (s) => s.category === "potable_water"
  );
  return (hasMedical ? 2 : 0) + (hasWater ? 1 : 0);
}

export function sortRequestsByPriority(
  requests: EmergencyRequest[]
): EmergencyRequest[] {
  return [...requests].sort((a, b) => {
    const urgDiff = URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency];
    if (urgDiff !== 0) return urgDiff;

    const lifeSafetyDiff = requestPriorityScore(b) - requestPriorityScore(a);
    if (lifeSafetyDiff !== 0) return lifeSafetyDiff;

    const popDiff = b.peopleImpacted - a.peopleImpacted;
    if (popDiff !== 0) return popDiff;

    return a.id.localeCompare(b.id);
  });
}

/**
 * Deterministic priority-aware dispatch planner.
 * Allocates warehouse stock without double-counting, respects vehicle capacity
 * and flood capability, computes shortest open routes via Dijkstra, and
 * submits every generated plan to PlanGuard verifyCandidatePlan.
 */
export function generateDeterministicDispatchPlan(
  options: PlannerRunOptions = {}
): DispatchPlannerResult {
  const startMs = Date.now();
  const state = options.scenarioState ?? buildAuthoritativeScenarioState();
  const planId = options.planId ?? "PLN-AUTO-RBF-01";
  const verifiedAt = options.verifiedAt ?? new Date().toISOString();

  const closedSet = new Set(options.closedSegmentIds ?? []);
  const floodRestrictedSet = new Set(options.floodRestrictedSegmentIds ?? []);
  const weatherThresholdCm = getFloodDepthThresholdCm(state.weatherSeverity);

  // Apply specialist-derived route closures/restrictions and authoritative weather threshold
  const effectiveState = {
    ...state,
    routeSegments: state.routeSegments.map((seg) => ({
      ...seg,
      isClosed: seg.isClosed || closedSet.has(seg.id),
      requiresFloodCapable:
        seg.requiresFloodCapable ||
        floodRestrictedSet.has(seg.id) ||
        seg.maxWaterDepthCm >= weatherThresholdCm,
    })),
  };

  const warehouseMap = new Map(effectiveState.warehouses.map((w) => [w.id, w]));
  const locationMap = new Map(effectiveState.locations.map((l) => [l.id, l]));
  const inventoryLedger = cloneInventoryLedger(effectiveState.warehouses);

  // Use Fleet Specialist preFilteredVehicles when provided; otherwise derive from state
  const sourceVehicles = options.preFilteredVehicles ?? effectiveState.vehicles;
  const eligibleVehicles = sourceVehicles
    .filter(
      (v) =>
        (v.status === "available" || v.status === "staging") &&
        v.fuelOrChargePct >= 20
    )
    .sort((a, b) => a.id.localeCompare(b.id));

  const vehicleNextFreeMin = new Map<string, number>();
  for (const v of eligibleVehicles) {
    vehicleNextFreeMin.set(v.id, 0);
  }

  const sortedRequests = sortRequestsByPriority(state.requests);
  const legs: PlannedDispatchLeg[] = [];
  const assignedVehicles: VehicleAssignmentSummary[] = [];
  const warehouseAllocations: WarehouseAllocationSummary[] = [];
  const deliveryRoutes: PlannedRouteDetail[] = [];
  const unmetDemand: UnmetDemandItem[] = [];
  const planningWarnings: string[] = [];

  let criticalFullyCovered = 0;
  let criticalPartiallyCovered = 0;
  let criticalUncovered = 0;
  const totalCriticalRequests = sortedRequests.filter(
    (r) => r.urgency === "critical"
  ).length;

  let legCounter = 1;

  for (const req of sortedRequests) {
    const destination = locationMap.get(req.locationId);
    if (!destination) {
      unmetDemand.push({
        requestId: req.id,
        locationId: req.locationId,
        locationName: req.locationName,
        urgency: req.urgency,
        reason: "Destination missing from authoritative location registry.",
        unfulfilledItems: req.requestedSupplies.map((s) => ({ ...s })),
      });
      if (req.urgency === "critical") criticalUncovered += 1;
      continue;
    }

    const bestCandidate = selectBestFeasibleCandidate(
      req,
      destination,
      effectiveState,
      inventoryLedger,
      eligibleVehicles,
      (vehicleId) => vehicleNextFreeMin.get(vehicleId) ?? 0
    );

    if (!bestCandidate) {
      const reason = `No open connected route and compatible available vehicle found for ${destination.name} (${destination.accessCondition.replaceAll("_", " ")}, ${destination.waterDepthCm} cm).`;
      unmetDemand.push({
        requestId: req.id,
        locationId: destination.id,
        locationName: destination.name,
        urgency: req.urgency,
        reason,
        unfulfilledItems: req.requestedSupplies.map((s) => ({ ...s })),
      });
      planningWarnings.push(`${req.id} (${destination.code}): ${reason}`);
      if (req.urgency === "critical") criticalUncovered += 1;
      continue;
    }

    const wh = warehouseMap.get(bestCandidate.warehouseId)!;
    const veh = eligibleVehicles.find((v) => v.id === bestCandidate.vehicleId)!;
    const whStock = inventoryLedger.get(wh.id)!;

    const { cargo, unfulfilledItems, allocations, totalLoadedKg } =
      packCargoForLeg(
        req,
        wh,
        veh,
        whStock,
        state.unitWeightKgByCategory
      );
    warehouseAllocations.push(...allocations);

    if (cargo.length === 0) {
      const reason = `Vehicle ${veh.callsign} or warehouse ${wh.code} could not fit any requested units.`;
      unmetDemand.push({
        requestId: req.id,
        locationId: destination.id,
        locationName: destination.name,
        urgency: req.urgency,
        reason,
        unfulfilledItems,
      });
      planningWarnings.push(`${req.id}: ${reason}`);
      if (req.urgency === "critical") criticalUncovered += 1;
      continue;
    }

    const legId = `LEG-AUTO-${String(legCounter).padStart(2, "0")}`;
    legCounter += 1;

    legs.push({
      legId,
      requestId: req.id,
      warehouseId: wh.id,
      destinationId: destination.id,
      vehicleId: veh.id,
      routeSegmentIds: bestCandidate.route.segmentIds,
      departureOffsetMinutes: bestCandidate.departureOffsetMinutes,
      cargo,
    });

    // Reserve vehicle schedule window (transit + 15m turnaround)
    vehicleNextFreeMin.set(
      veh.id,
      bestCandidate.departureOffsetMinutes +
        bestCandidate.route.totalDurationMinutes +
        15
    );

    assignedVehicles.push({
      legId,
      vehicleId: veh.id,
      callsign: veh.callsign,
      vehicleType: veh.type,
      requestId: req.id,
      destinationName: destination.name,
      payloadKg: Number(totalLoadedKg.toFixed(1)),
      maxCapacityKg: veh.maxCapacityKg,
      departureOffsetMinutes: bestCandidate.departureOffsetMinutes,
      estimatedMinutes: bestCandidate.route.totalDurationMinutes,
    });

    deliveryRoutes.push({
      legId,
      warehouseId: wh.id,
      warehouseCode: wh.code,
      destinationId: destination.id,
      destinationName: destination.name,
      segmentIds: bestCandidate.route.segmentIds,
      segmentNames: bestCandidate.route.segments.map((s) => s.name),
      totalDistanceKm: bestCandidate.route.totalDistanceKm,
      estimatedMinutes: bestCandidate.route.totalDurationMinutes,
    });

    if (unfulfilledItems.length > 0) {
      unmetDemand.push({
        requestId: req.id,
        locationId: destination.id,
        locationName: destination.name,
        urgency: req.urgency,
        reason: `Partial allocation capped by ${veh.callsign} payload limit (${veh.maxCapacityKg} kg).`,
        unfulfilledItems,
      });
      if (req.urgency === "critical") criticalPartiallyCovered += 1;
    } else if (req.urgency === "critical") {
      criticalFullyCovered += 1;
    }
  }

  const plan: CandidateDeliveryPlan = {
    planId,
    scenarioId: state.scenarioId,
    label: "Deterministic Priority-Aware Dispatch Plan",
    legs,
  };

  // Mandatory PlanGuard verification — always verifies against authoritative state
  const verification = verifyCandidatePlan(plan, {
    scenarioState: state,
    verifiedAt,
  });

  const criticalDemandCoverage: CriticalDemandCoverage = {
    totalCriticalRequests,
    fullyCoveredCritical: criticalFullyCovered,
    partiallyCoveredCritical: criticalPartiallyCovered,
    uncoveredCritical: criticalUncovered,
    coveragePct:
      totalCriticalRequests > 0
        ? Math.round(
            ((criticalFullyCovered + criticalPartiallyCovered * 0.5) /
              totalCriticalRequests) *
              100
          )
        : 100,
  };

  const planningDurationMs = Math.max(1, Date.now() - startMs);

  return {
    plan,
    verification,
    assignedVehicles,
    warehouseAllocations,
    deliveryRoutes,
    unmetDemand,
    criticalDemandCoverage,
    totalPlannedDeliveries: legs.length,
    planningDurationMs,
    planningWarnings,
  };
}
