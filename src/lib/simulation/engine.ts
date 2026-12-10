import type { EmergencyRequest, SupplyCategory } from "@/lib/types";
import {
  findShortestOpenRoute,
  generateDeterministicDispatchPlan,
  sortRequestsByPriority,
} from "@/lib/planner";
import type {
  DispatchPlannerResult,
  PlannedRouteDetail,
  UnmetDemandItem,
  VehicleAssignmentSummary,
  WarehouseAllocationSummary,
} from "@/lib/planner";
import {
  buildAuthoritativeScenarioState,
  verifyCandidatePlan,
} from "@/lib/verifier";
import type {
  AuthoritativeScenarioState,
  CandidateDeliveryPlan,
  CargoLineItem,
  PlannedDispatchLeg,
  RouteSegmentRef,
} from "@/lib/verifier";
import type {
  AssignmentComparisonItem,
  DisruptionEventRecord,
  DisruptionEventType,
  SimulationStateSnapshot,
  StabilityMetrics,
} from "./types";

const SUPPLY_PRIORITY_RANK: Record<SupplyCategory, number> = {
  medical_kits: 0,
  potable_water: 1,
  emergency_rations: 2,
  power_comms: 3,
  shelter_blankets: 4,
};

function cloneScenarioState(
  state: AuthoritativeScenarioState
): AuthoritativeScenarioState {
  return {
    ...state,
    warehouses: state.warehouses.map((w) => ({
      ...w,
      coordinates: { ...w.coordinates },
      inventory: w.inventory.map((i) => ({ ...i })),
    })),
    vehicles: state.vehicles.map((v) => ({
      ...v,
      coordinates: { ...v.coordinates },
    })),
    locations: state.locations.map((l) => ({
      ...l,
      coordinates: { ...l.coordinates },
    })),
    requests: state.requests.map((r) => ({
      ...r,
      requestedSupplies: r.requestedSupplies.map((s) => ({ ...s })),
    })),
    routeSegments: state.routeSegments.map((s) => ({ ...s })),
    unitWeightKgByCategory: { ...state.unitWeightKgByCategory },
  };
}

export function createInitialSimulationState(): AuthoritativeScenarioState {
  const base = cloneScenarioState(buildAuthoritativeScenarioState());

  // In the interactive simulation baseline, East Causeway Bridge starts open
  // so EAST_CAUSEWAY_BRIDGE_CLOSED disrupts an active initial route.
  const bridge = base.routeSegments.find(
    (s) => s.id === "seg-east-causeway-bridge"
  );
  if (bridge) {
    bridge.isClosed = false;
    bridge.closureReason = undefined;
    bridge.maxWaterDepthCm = 50;
  }

  // Provide an open longer detour corridor for minimal-repair reassignment
  const hasDetour = base.routeSegments.some(
    (s) => s.id === "seg-east-causeway-detour"
  );
  if (!hasDetour) {
    base.routeSegments.push({
      id: "seg-east-causeway-detour",
      name: "South-East Flood Detour",
      fromNodeId: "wh-02",
      toNodeId: "loc-03",
      distanceKm: 24.5,
      estimatedMinutes: 48,
      isClosed: false,
      maxWaterDepthCm: 95,
      requiresFloodCapable: true,
    });
  }

  // Ensure loc-03 starts reachable by flood-capable vehicles before closure
  const loc03 = base.locations.find((l) => l.id === "loc-03");
  if (loc03) {
    loc03.accessCondition = "boat_or_amphibious";
  }

  return base;
}

export function createInitialSimulationSnapshot(): SimulationStateSnapshot {
  return {
    cycle: 0,
    scenarioState: createInitialSimulationState(),
    activeEvents: [],
    initialPlanResult: null,
    currentPlanResult: null,
    lastStability: null,
    comparisons: [],
    usedFallbackPlanner: false,
    replanMode: "INITIAL",
  };
}

export function generateSimulationInitialPlan(
  snapshot: SimulationStateSnapshot,
  verifiedAt = "2026-12-10T12:30:00Z"
): SimulationStateSnapshot {
  const planResult = generateDeterministicDispatchPlan({
    scenarioState: snapshot.scenarioState,
    verifiedAt,
    planId: "PLN-SIM-INIT-01",
  });

  return {
    ...snapshot,
    initialPlanResult: planResult,
    currentPlanResult: planResult,
    lastStability: null,
    comparisons: [],
    usedFallbackPlanner: false,
    replanMode: "INITIAL",
  };
}

export function applyDisruptionEvent(
  snapshot: SimulationStateSnapshot,
  eventType: DisruptionEventType,
  triggeredAt = "2026-12-10T12:32:00Z",
  targetVehicleId?: string
): SimulationStateSnapshot {
  const nextState = cloneScenarioState(snapshot.scenarioState);
  const eventNumber = snapshot.activeEvents.length + 1;
  let record: DisruptionEventRecord;

  if (eventType === "EAST_CAUSEWAY_BRIDGE_CLOSED") {
    const bridge = nextState.routeSegments.find(
      (s) => s.id === "seg-east-causeway-bridge"
    );
    if (bridge) {
      bridge.isClosed = true;
      bridge.maxWaterDepthCm = 140;
      bridge.closureReason =
        "East Causeway Bridge closed due to 140 cm flood crest.";
    }
    record = {
      id: `EVT-SIM-${eventNumber}`,
      type: eventType,
      label: "East Causeway Bridge Closed",
      detail:
        "seg-east-causeway-bridge marked impassable (140 cm flood crest).",
      triggeredAt,
    };
  } else if (eventType === "VEHICLE_BREAKDOWN") {
    const preferredId =
      targetVehicleId ??
      snapshot.currentPlanResult?.plan.legs[0]?.vehicleId ??
      "veh-02";
    const vehicle =
      nextState.vehicles.find((v) => v.id === preferredId) ??
      nextState.vehicles.find(
        (v) => v.status === "available" || v.status === "staging"
      );

    if (vehicle) {
      vehicle.status = "maintenance";
      vehicle.corridorLabel = "Breakdown · Mechanical Lock";
    }

    record = {
      id: `EVT-SIM-${eventNumber}`,
      type: eventType,
      label: `Vehicle Breakdown (${vehicle?.callsign ?? preferredId})`,
      detail: `${vehicle?.callsign ?? preferredId} moved to maintenance and cannot execute dispatches.`,
      triggeredAt,
    };
  } else {
    const alreadyExists = nextState.requests.some((r) => r.id === "REQ-2050");
    if (!alreadyExists) {
      const newCriticalReq: EmergencyRequest = {
        id: "REQ-2050",
        locationId: "loc-04",
        locationName: "Riverside School Camp",
        sector: "Sector N3",
        urgency: "critical",
        status: "pending_verification",
        peopleImpacted: 380,
        reportedAt: "12:31 IST",
        notes:
          "Urgent medical triage surge: 25 trauma kits and 120 potable water cases required immediately.",
        requestedSupplies: [
          {
            category: "medical_kits",
            label: "Trauma & Cholera Kits",
            quantity: 25,
            unit: "kits",
          },
          {
            category: "potable_water",
            label: "Potable Water Cases",
            quantity: 120,
            unit: "cases",
          },
        ],
      };
      nextState.requests.push(newCriticalReq);
    }

    record = {
      id: `EVT-SIM-${eventNumber}`,
      type: eventType,
      label: "New Critical Medical Request (REQ-2050)",
      detail:
        "Critical medical surge injected for Riverside School Camp (LOC-04): 25 Trauma Kits + 120 Water Cases.",
      triggeredAt,
    };
  }

  return {
    ...snapshot,
    cycle: snapshot.cycle + 1,
    scenarioState: nextState,
    activeEvents: [record, ...snapshot.activeEvents],
  };
}

function formatLegSummary(
  leg: PlannedDispatchLeg,
  state: AuthoritativeScenarioState
): string {
  const veh = state.vehicles.find((v) => v.id === leg.vehicleId);
  const wh = state.warehouses.find((w) => w.id === leg.warehouseId);
  const segNames = leg.routeSegmentIds.map(
    (id) => state.routeSegments.find((s) => s.id === id)?.name ?? id
  );
  return `${veh?.callsign ?? leg.vehicleId} from ${wh?.code ?? leg.warehouseId} via ${segNames.join(" -> ")} (t+${leg.departureOffsetMinutes}m)`;
}

function checkLegPreservable(
  leg: PlannedDispatchLeg,
  state: AuthoritativeScenarioState,
  inventoryLedger: Map<string, Map<SupplyCategory, number>>,
  vehicleSchedule: Map<string, Array<{ start: number; end: number }>>
): { ok: true; durationMinutes: number; payloadKg: number } | { ok: false; reason: string } {
  const warehouse = state.warehouses.find((w) => w.id === leg.warehouseId);
  const vehicle = state.vehicles.find((v) => v.id === leg.vehicleId);
  const destination = state.locations.find((l) => l.id === leg.destinationId);
  const request = state.requests.find((r) => r.id === leg.requestId);

  if (!warehouse || !vehicle || !destination || !request) {
    return { ok: false, reason: "Missing authoritative entity reference." };
  }

  if (vehicle.status !== "available" && vehicle.status !== "staging") {
    return {
      ok: false,
      reason: `Assigned vehicle ${vehicle.callsign} is unavailable (${vehicle.status}).`,
    };
  }

  if (vehicle.fuelOrChargePct < 20) {
    return { ok: false, reason: `${vehicle.callsign} fuel below 20%.` };
  }

  const segments: RouteSegmentRef[] = [];
  for (const segId of leg.routeSegmentIds) {
    const seg = state.routeSegments.find((s) => s.id === segId);
    if (!seg) {
      return { ok: false, reason: `Route segment ${segId} not found.` };
    }
    if (seg.isClosed) {
      return {
        ok: false,
        reason: seg.closureReason ?? `Corridor ${seg.name} is closed.`,
      };
    }
    if (seg.requiresFloodCapable && !vehicle.floodFordingCapable) {
      return {
        ok: false,
        reason: `${vehicle.callsign} cannot traverse flood corridor ${seg.name}.`,
      };
    }
    segments.push(seg);
  }

  if (
    segments.length === 0 ||
    segments[0].fromNodeId !== leg.warehouseId ||
    segments[segments.length - 1].toNodeId !== leg.destinationId
  ) {
    return { ok: false, reason: "Route connectivity broken." };
  }

  const needsFloodCapable =
    destination.accessCondition === "boat_or_amphibious" ||
    destination.accessCondition === "high_clearance_only" ||
    destination.accessCondition === "corridor_flooded" ||
    destination.waterDepthCm > 55;
  if (needsFloodCapable && !vehicle.floodFordingCapable) {
    return {
      ok: false,
      reason: `${vehicle.callsign} lacks flood-fording capability for ${destination.name}.`,
    };
  }

  let payloadKg = 0;
  const whStock = inventoryLedger.get(warehouse.id);
  for (const item of leg.cargo) {
    const available = whStock?.get(item.category) ?? 0;
    if (available < item.quantity) {
      return {
        ok: false,
        reason: `Insufficient ${item.label} in ${warehouse.code}.`,
      };
    }
    payloadKg +=
      item.quantity * (state.unitWeightKgByCategory[item.category] ?? 1);
  }

  if (payloadKg > vehicle.maxCapacityKg) {
    return {
      ok: false,
      reason: `Payload ${payloadKg} kg exceeds ${vehicle.callsign} capacity.`,
    };
  }

  const durationMinutes = segments.reduce((s, seg) => s + seg.estimatedMinutes, 0);
  if (leg.departureOffsetMinutes + durationMinutes > state.maxDeliveryWindowMinutes) {
    return { ok: false, reason: "Delivery exceeds operational time window." };
  }

  const start = leg.departureOffsetMinutes;
  const end = start + Math.max(10, durationMinutes) + 15;
  const existingSlots = vehicleSchedule.get(vehicle.id) ?? [];
  for (const slot of existingSlots) {
    if (start < slot.end && slot.start < end) {
      return { ok: false, reason: "Overlapping vehicle schedule." };
    }
  }

  return { ok: true, durationMinutes, payloadKg };
}

function computeStabilityAndComparisons(
  previousPlan: CandidateDeliveryPlan,
  revisedPlan: CandidateDeliveryPlan,
  previousState: AuthoritativeScenarioState,
  revisedState: AuthoritativeScenarioState,
  removalReasons: Map<string, string>
): { stability: StabilityMetrics; comparisons: AssignmentComparisonItem[] } {
  const prevByReq = new Map(previousPlan.legs.map((l) => [l.requestId, l]));
  const revByReq = new Map(revisedPlan.legs.map((l) => [l.requestId, l]));

  let preservedAssignments = 0;
  let changedAssignments = 0;
  let removedAssignments = 0;
  let newlyAssignedDeliveries = 0;
  const comparisons: AssignmentComparisonItem[] = [];

  for (const [reqId, prevLeg] of prevByReq.entries()) {
    const revLeg = revByReq.get(reqId);
    const reqName =
      revisedState.requests.find((r) => r.id === reqId)?.locationName ??
      prevLeg.destinationId;

    if (!revLeg) {
      removedAssignments += 1;
      comparisons.push({
        requestId: reqId,
        locationName: reqName,
        changeKind: "removed",
        previousSummary: formatLegSummary(prevLeg, previousState),
        reason:
          removalReasons.get(reqId) ??
          "Removed during replanning due to resource or route constraints.",
      });
      continue;
    }

    const sameAssignment =
      prevLeg.warehouseId === revLeg.warehouseId &&
      prevLeg.destinationId === revLeg.destinationId &&
      prevLeg.vehicleId === revLeg.vehicleId &&
      prevLeg.routeSegmentIds.join(",") === revLeg.routeSegmentIds.join(",") &&
      prevLeg.departureOffsetMinutes === revLeg.departureOffsetMinutes;

    if (sameAssignment) {
      preservedAssignments += 1;
      comparisons.push({
        requestId: reqId,
        locationName: reqName,
        changeKind: "preserved",
        previousSummary: formatLegSummary(prevLeg, previousState),
        revisedSummary: formatLegSummary(revLeg, revisedState),
        reason: "Unaffected by disruption; preserved to minimize operational churn.",
      });
    } else {
      changedAssignments += 1;
      comparisons.push({
        requestId: reqId,
        locationName: reqName,
        changeKind: "reassigned",
        previousSummary: formatLegSummary(prevLeg, previousState),
        revisedSummary: formatLegSummary(revLeg, revisedState),
        reason:
          removalReasons.get(reqId) ??
          "Reassigned to alternate feasible vehicle or open route.",
      });
    }
  }

  for (const [reqId, revLeg] of revByReq.entries()) {
    if (!prevByReq.has(reqId)) {
      newlyAssignedDeliveries += 1;
      const reqName =
        revisedState.requests.find((r) => r.id === reqId)?.locationName ??
        revLeg.destinationId;
      comparisons.push({
        requestId: reqId,
        locationName: reqName,
        changeKind: "new",
        revisedSummary: formatLegSummary(revLeg, revisedState),
        reason: "Newly added or previously unserved priority request assigned.",
      });
    }
  }

  const previousAssignmentCount = previousPlan.legs.length;
  const preservedPct =
    previousAssignmentCount > 0
      ? Math.round((preservedAssignments / previousAssignmentCount) * 100)
      : 100;

  return {
    stability: {
      previousAssignmentCount,
      preservedAssignments,
      changedAssignments,
      removedAssignments,
      newlyAssignedDeliveries,
      preservedPct,
    },
    comparisons,
  };
}

export interface ReplanOptions {
  verifiedAt?: string;
  /** Force full deterministic fallback (used for testing fallback behavior) */
  forceFullFallback?: boolean;
}

export function runStabilityAwareReplan(
  snapshot: SimulationStateSnapshot,
  options: ReplanOptions = {}
): SimulationStateSnapshot {
  const startMs = Date.now();
  const verifiedAt = options.verifiedAt ?? "2026-12-10T12:35:00Z";
  const state = snapshot.scenarioState;

  if (!snapshot.currentPlanResult) {
    const initial = generateSimulationInitialPlan(snapshot, verifiedAt);
    return {
      ...initial,
      replanMode: "INITIAL",
    };
  }

  const previousResult = snapshot.currentPlanResult;
  const previousPlan = previousResult.plan;
  const planId = `PLN-SIM-REV-${String(snapshot.cycle + 1).padStart(2, "0")}`;

  // Prepare inventory & schedule ledgers
  const inventoryLedger = new Map<string, Map<SupplyCategory, number>>();
  for (const wh of state.warehouses) {
    const stock = new Map<SupplyCategory, number>();
    for (const item of wh.inventory) {
      stock.set(item.category, (stock.get(item.category) ?? 0) + item.quantity);
    }
    inventoryLedger.set(wh.id, stock);
  }

  const vehicleSchedule = new Map<string, Array<{ start: number; end: number }>>();
  const preservedLegs: PlannedDispatchLeg[] = [];
  const preservedRequestIds = new Set<string>();
  const removalReasons = new Map<string, string>();

  const assignedVehicles: VehicleAssignmentSummary[] = [];
  const warehouseAllocations: WarehouseAllocationSummary[] = [];
  const deliveryRoutes: PlannedRouteDetail[] = [];

  // 1. Preserve only strictly valid, unaffected legs
  if (!options.forceFullFallback) {
    for (const leg of previousPlan.legs) {
      const check = checkLegPreservable(
        leg,
        state,
        inventoryLedger,
        vehicleSchedule
      );
      if (!check.ok) {
        removalReasons.set(leg.requestId, check.reason);
        continue;
      }

      const wh = state.warehouses.find((w) => w.id === leg.warehouseId)!;
      const veh = state.vehicles.find((v) => v.id === leg.vehicleId)!;
      const dest = state.locations.find((l) => l.id === leg.destinationId)!;
      const whStock = inventoryLedger.get(wh.id)!;

      for (const item of leg.cargo) {
        const current = whStock.get(item.category) ?? 0;
        whStock.set(item.category, current - item.quantity);
        warehouseAllocations.push({
          warehouseId: wh.id,
          warehouseCode: wh.code,
          warehouseName: wh.name,
          category: item.category,
          label: item.label,
          allocatedQuantity: item.quantity,
          unit: item.unit,
          remainingQuantity: current - item.quantity,
        });
      }

      const slots = vehicleSchedule.get(veh.id) ?? [];
      slots.push({
        start: leg.departureOffsetMinutes,
        end: leg.departureOffsetMinutes + Math.max(10, check.durationMinutes) + 15,
      });
      vehicleSchedule.set(veh.id, slots);

      preservedLegs.push({ ...leg });
      preservedRequestIds.add(leg.requestId);

      const segs = leg.routeSegmentIds.map(
        (id) => state.routeSegments.find((s) => s.id === id)!
      );

      assignedVehicles.push({
        legId: leg.legId,
        vehicleId: veh.id,
        callsign: veh.callsign,
        vehicleType: veh.type,
        requestId: leg.requestId,
        destinationName: dest.name,
        payloadKg: Number(check.payloadKg.toFixed(1)),
        maxCapacityKg: veh.maxCapacityKg,
        departureOffsetMinutes: leg.departureOffsetMinutes,
        estimatedMinutes: check.durationMinutes,
      });

      deliveryRoutes.push({
        legId: leg.legId,
        warehouseId: wh.id,
        warehouseCode: wh.code,
        destinationId: dest.id,
        destinationName: dest.name,
        segmentIds: segs.map((s) => s.id),
        segmentNames: segs.map((s) => s.name),
        totalDistanceKm: Number(
          segs.reduce((sum, s) => sum + s.distanceKm, 0).toFixed(2)
        ),
        estimatedMinutes: check.durationMinutes,
      });
    }
  }

  // 2. Reassign unserved / removed / newly added requests by priority
  const remainingRequests = sortRequestsByPriority(
    state.requests.filter((r) => !preservedRequestIds.has(r.id))
  );
  const eligibleVehicles = state.vehicles
    .filter(
      (v) =>
        (v.status === "available" || v.status === "staging") &&
        v.fuelOrChargePct >= 20
    )
    .sort((a, b) => a.id.localeCompare(b.id));

  const newLegs: PlannedDispatchLeg[] = [];
  const unmetDemand: UnmetDemandItem[] = [];
  const planningWarnings: string[] = [];
  let legCounter = preservedLegs.length + 1;

  for (const req of remainingRequests) {
    const dest = state.locations.find((l) => l.id === req.locationId);
    if (!dest) continue;

    const needsFloodCapable =
      dest.accessCondition === "boat_or_amphibious" ||
      dest.accessCondition === "high_clearance_only" ||
      dest.accessCondition === "corridor_flooded" ||
      dest.waterDepthCm > 55;

    let best: {
      warehouseId: string;
      vehicleId: string;
      departureOffsetMinutes: number;
      route: NonNullable<ReturnType<typeof findShortestOpenRoute>>;
      arrivalMinute: number;
    } | null = null;

    for (const wh of [...state.warehouses].sort((a, b) =>
      a.id.localeCompare(b.id)
    )) {
      const whStock = inventoryLedger.get(wh.id);
      if (!whStock) continue;
      if (!req.requestedSupplies.some((s) => (whStock.get(s.category) ?? 0) > 0)) {
        continue;
      }

      for (const veh of eligibleVehicles) {
        if (needsFloodCapable && !veh.floodFordingCapable) continue;
        const route = findShortestOpenRoute(
          wh.id,
          dest.id,
          state.routeSegments,
          veh.floodFordingCapable
        );
        if (!route) continue;

        const slots = vehicleSchedule.get(veh.id) ?? [];
        const nextFree =
          slots.length > 0 ? Math.max(...slots.map((s) => s.end)) : 0;
        const arrivalMinute = nextFree + route.totalDurationMinutes;
        if (arrivalMinute > state.maxDeliveryWindowMinutes) continue;

        if (!best || arrivalMinute < best.arrivalMinute) {
          best = {
            warehouseId: wh.id,
            vehicleId: veh.id,
            departureOffsetMinutes: nextFree,
            route,
            arrivalMinute,
          };
        }
      }
    }

    if (!best) {
      const reason = `No feasible open route or compatible available vehicle for ${dest.name}.`;
      unmetDemand.push({
        requestId: req.id,
        locationId: dest.id,
        locationName: dest.name,
        urgency: req.urgency,
        reason,
        unfulfilledItems: req.requestedSupplies.map((s) => ({ ...s })),
      });
      planningWarnings.push(`${req.id}: ${reason}`);
      continue;
    }

    const wh = state.warehouses.find((w) => w.id === best!.warehouseId)!;
    const veh = eligibleVehicles.find((v) => v.id === best!.vehicleId)!;
    const whStock = inventoryLedger.get(wh.id)!;

    const orderedSupplies = [...req.requestedSupplies].sort(
      (a, b) =>
        SUPPLY_PRIORITY_RANK[a.category] - SUPPLY_PRIORITY_RANK[b.category]
    );
    let remainingCap = veh.maxCapacityKg;
    let totalLoadedKg = 0;
    const cargo: CargoLineItem[] = [];
    const unfulfilledItems: CargoLineItem[] = [];

    for (const s of orderedSupplies) {
      const unitWeight = state.unitWeightKgByCategory[s.category] ?? 1;
      const avail = whStock.get(s.category) ?? 0;
      const maxFit = unitWeight > 0 ? Math.floor(remainingCap / unitWeight) : s.quantity;
      const qty = Math.min(s.quantity, avail, maxFit);
      if (qty > 0) {
        whStock.set(s.category, avail - qty);
        remainingCap -= qty * unitWeight;
        totalLoadedKg += qty * unitWeight;
        cargo.push({
          category: s.category,
          label: s.label,
          quantity: qty,
          unit: s.unit,
          unitWeightKg: unitWeight,
        });
        warehouseAllocations.push({
          warehouseId: wh.id,
          warehouseCode: wh.code,
          warehouseName: wh.name,
          category: s.category,
          label: s.label,
          allocatedQuantity: qty,
          unit: s.unit,
          remainingQuantity: avail - qty,
        });
      }
      if (qty < s.quantity) {
        unfulfilledItems.push({
          category: s.category,
          label: s.label,
          quantity: s.quantity - qty,
          unit: s.unit,
        });
      }
    }

    if (cargo.length === 0) continue;

    const legId = `LEG-REP-${String(legCounter).padStart(2, "0")}`;
    legCounter += 1;

    newLegs.push({
      legId,
      requestId: req.id,
      warehouseId: wh.id,
      destinationId: dest.id,
      vehicleId: veh.id,
      routeSegmentIds: best.route.segmentIds,
      departureOffsetMinutes: best.departureOffsetMinutes,
      cargo,
    });

    const slots = vehicleSchedule.get(veh.id) ?? [];
    slots.push({
      start: best.departureOffsetMinutes,
      end: best.departureOffsetMinutes + best.route.totalDurationMinutes + 15,
    });
    vehicleSchedule.set(veh.id, slots);

    assignedVehicles.push({
      legId,
      vehicleId: veh.id,
      callsign: veh.callsign,
      vehicleType: veh.type,
      requestId: req.id,
      destinationName: dest.name,
      payloadKg: Number(totalLoadedKg.toFixed(1)),
      maxCapacityKg: veh.maxCapacityKg,
      departureOffsetMinutes: best.departureOffsetMinutes,
      estimatedMinutes: best.route.totalDurationMinutes,
    });

    deliveryRoutes.push({
      legId,
      warehouseId: wh.id,
      warehouseCode: wh.code,
      destinationId: dest.id,
      destinationName: dest.name,
      segmentIds: best.route.segmentIds,
      segmentNames: best.route.segments.map((s) => s.name),
      totalDistanceKm: best.route.totalDistanceKm,
      estimatedMinutes: best.route.totalDurationMinutes,
    });

    if (unfulfilledItems.length > 0) {
      unmetDemand.push({
        requestId: req.id,
        locationId: dest.id,
        locationName: dest.name,
        urgency: req.urgency,
        reason: `Partial allocation capped by ${veh.callsign} payload limit.`,
        unfulfilledItems,
      });
    }
  }

  const repairedPlan: CandidateDeliveryPlan = {
    planId,
    scenarioId: state.scenarioId,
    label: "Stability-Aware Minimal-Disruption Repaired Plan",
    legs: [...preservedLegs, ...newLegs],
  };

  const repairedVerification = verifyCandidatePlan(repairedPlan, {
    scenarioState: state,
    verifiedAt,
  });

  // 3. Fallback to full deterministic planner if minimal repair fails verification or forced
  let finalResult: DispatchPlannerResult;
  let usedFallbackPlanner = false;

  if (options.forceFullFallback || !repairedVerification.accepted) {
    usedFallbackPlanner = true;
    finalResult = generateDeterministicDispatchPlan({
      scenarioState: state,
      verifiedAt,
      planId: `${planId}-FB`,
    });
  } else {
    const totalCritical = state.requests.filter(
      (r) => r.urgency === "critical"
    ).length;
    const unmetCriticalIds = new Set(
      unmetDemand.filter((u) => u.urgency === "critical").map((u) => u.requestId)
    );
    const coveredCriticalIds = new Set(
      repairedPlan.legs
        .filter((l) => {
          const r = state.requests.find((req) => req.id === l.requestId);
          return r?.urgency === "critical";
        })
        .map((l) => l.requestId)
    );

    let fullCrit = 0;
    let partCrit = 0;
    for (const cid of coveredCriticalIds) {
      if (unmetCriticalIds.has(cid)) partCrit += 1;
      else fullCrit += 1;
    }
    const uncovCrit = Math.max(0, totalCritical - fullCrit - partCrit);

    finalResult = {
      plan: repairedPlan,
      verification: repairedVerification,
      assignedVehicles,
      warehouseAllocations,
      deliveryRoutes,
      unmetDemand,
      criticalDemandCoverage: {
        totalCriticalRequests: totalCritical,
        fullyCoveredCritical: fullCrit,
        partiallyCoveredCritical: partCrit,
        uncoveredCritical: uncovCrit,
        coveragePct:
          totalCritical > 0
            ? Math.round(((fullCrit + partCrit * 0.5) / totalCritical) * 100)
            : 100,
      },
      totalPlannedDeliveries: repairedPlan.legs.length,
      planningDurationMs: Math.max(1, Date.now() - startMs),
      planningWarnings,
    };
  }

  const { stability, comparisons } = computeStabilityAndComparisons(
    previousPlan,
    finalResult.plan,
    snapshot.scenarioState,
    state,
    removalReasons
  );

  return {
    ...snapshot,
    currentPlanResult: finalResult,
    lastStability: stability,
    comparisons,
    usedFallbackPlanner,
    replanMode: usedFallbackPlanner ? "FULL_FALLBACK" : "MINIMAL_REPAIR",
  };
}
