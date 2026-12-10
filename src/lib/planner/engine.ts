import type {
  EmergencyRequest,
  SupplyCategory,
  UrgencyLevel,
} from "@/lib/types";
import {
  buildAuthoritativeScenarioState,
  verifyCandidatePlan,
} from "@/lib/verifier";
import type {
  CandidateDeliveryPlan,
  CargoLineItem,
  PlannedDispatchLeg,
} from "@/lib/verifier";
import { findShortestOpenRoute } from "./router";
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

const SUPPLY_PRIORITY_RANK: Record<SupplyCategory, number> = {
  medical_kits: 0,
  potable_water: 1,
  emergency_rations: 2,
  power_comms: 3,
  shelter_blankets: 4,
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

  const warehouseMap = new Map(state.warehouses.map((w) => [w.id, w]));
  const locationMap = new Map(state.locations.map((l) => [l.id, l]));

  // Clone warehouse stock ledger to guarantee conservation
  const inventoryLedger = new Map<string, Map<SupplyCategory, number>>();
  for (const wh of state.warehouses) {
    const stock = new Map<SupplyCategory, number>();
    for (const item of wh.inventory) {
      stock.set(item.category, (stock.get(item.category) ?? 0) + item.quantity);
    }
    inventoryLedger.set(wh.id, stock);
  }

  // Track next free dispatch minute per eligible vehicle
  const eligibleVehicles = state.vehicles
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

    const needsFloodCapable =
      destination.accessCondition === "boat_or_amphibious" ||
      destination.accessCondition === "high_clearance_only" ||
      destination.accessCondition === "corridor_flooded" ||
      destination.waterDepthCm > 55;

    // Evaluate all feasible (warehouse, vehicle, route) candidates
    let bestCandidate: {
      warehouseId: string;
      vehicleId: string;
      departureOffsetMinutes: number;
      route: NonNullable<ReturnType<typeof findShortestOpenRoute>>;
      arrivalMinute: number;
      homeBonus: number;
    } | null = null;

    const sortedWarehouses = [...state.warehouses].sort((a, b) =>
      a.id.localeCompare(b.id)
    );

    for (const wh of sortedWarehouses) {
      const whStock = inventoryLedger.get(wh.id);
      if (!whStock) continue;

      const hasAnyNeededStock = req.requestedSupplies.some(
        (s) => (whStock.get(s.category) ?? 0) > 0
      );
      if (!hasAnyNeededStock) continue;

      for (const veh of eligibleVehicles) {
        if (needsFloodCapable && !veh.floodFordingCapable) continue;

        const route = findShortestOpenRoute(
          wh.id,
          destination.id,
          state.routeSegments,
          veh.floodFordingCapable
        );
        if (!route) continue;

        const departureOffset = vehicleNextFreeMin.get(veh.id) ?? 0;
        const arrivalMinute = departureOffset + route.totalDurationMinutes;
        if (arrivalMinute > state.maxDeliveryWindowMinutes) continue;

        const homeBonus = veh.homeWarehouseId === wh.id ? 0 : 1;

        if (
          !bestCandidate ||
          arrivalMinute < bestCandidate.arrivalMinute ||
          (arrivalMinute === bestCandidate.arrivalMinute &&
            homeBonus < bestCandidate.homeBonus) ||
          (arrivalMinute === bestCandidate.arrivalMinute &&
            homeBonus === bestCandidate.homeBonus &&
            wh.id.localeCompare(bestCandidate.warehouseId) < 0)
        ) {
          bestCandidate = {
            warehouseId: wh.id,
            vehicleId: veh.id,
            departureOffsetMinutes: departureOffset,
            route,
            arrivalMinute,
            homeBonus,
          };
        }
      }
    }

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
    const veh = eligibleVehicles.find((v) => v.id === bestCandidate!.vehicleId)!;
    const whStock = inventoryLedger.get(wh.id)!;

    // Pack cargo in life-safety priority order within stock & vehicle capacity
    const orderedSupplies = [...req.requestedSupplies].sort(
      (a, b) =>
        SUPPLY_PRIORITY_RANK[a.category] - SUPPLY_PRIORITY_RANK[b.category]
    );

    let remainingCapacityKg = veh.maxCapacityKg;
    let totalLoadedKg = 0;
    const cargo: CargoLineItem[] = [];
    const unfulfilledItems: CargoLineItem[] = [];

    for (const supply of orderedSupplies) {
      const unitWeight = state.unitWeightKgByCategory[supply.category] ?? 1;
      const availableQty = whStock.get(supply.category) ?? 0;
      const maxFitByWeight =
        unitWeight > 0 ? Math.floor(remainingCapacityKg / unitWeight) : supply.quantity;
      const allocateQty = Math.min(supply.quantity, availableQty, maxFitByWeight);

      if (allocateQty > 0) {
        whStock.set(supply.category, availableQty - allocateQty);
        const itemWeight = allocateQty * unitWeight;
        remainingCapacityKg -= itemWeight;
        totalLoadedKg += itemWeight;

        cargo.push({
          category: supply.category,
          label: supply.label,
          quantity: allocateQty,
          unit: supply.unit,
          unitWeightKg: unitWeight,
        });

        warehouseAllocations.push({
          warehouseId: wh.id,
          warehouseCode: wh.code,
          warehouseName: wh.name,
          category: supply.category,
          label: supply.label,
          allocatedQuantity: allocateQty,
          unit: supply.unit,
          remainingQuantity: availableQty - allocateQty,
        });
      }

      if (allocateQty < supply.quantity) {
        unfulfilledItems.push({
          category: supply.category,
          label: supply.label,
          quantity: supply.quantity - allocateQty,
          unit: supply.unit,
        });
      }
    }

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

  // Mandatory PlanGuard verification — never bypass the verifier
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
