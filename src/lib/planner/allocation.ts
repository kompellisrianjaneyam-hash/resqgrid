import type {
  AffectedLocation,
  EmergencyRequest,
  FleetVehicle,
  SupplyCategory,
  Warehouse,
} from "@/lib/types";
import type {
  AuthoritativeScenarioState,
  CargoLineItem,
  PlannedDispatchLeg,
} from "@/lib/verifier";
import { findShortestOpenRoute } from "./router";
import type { ShortestRouteResult } from "./router";
import type {
  CriticalDemandCoverage,
  UnmetDemandItem,
  WarehouseAllocationSummary,
} from "./types";

export const SUPPLY_PRIORITY_RANK: Record<SupplyCategory, number> = {
  medical_kits: 0,
  potable_water: 1,
  emergency_rations: 2,
  power_comms: 3,
  shelter_blankets: 4,
};

/**
 * Clones warehouse inventory into a mutable conservation ledger so
 * allocations cannot over-spend or double-count stock across legs.
 */
export function cloneInventoryLedger(
  warehouses: Warehouse[]
): Map<string, Map<SupplyCategory, number>> {
  const ledger = new Map<string, Map<SupplyCategory, number>>();
  for (const wh of warehouses) {
    const stock = new Map<SupplyCategory, number>();
    for (const item of wh.inventory) {
      stock.set(item.category, (stock.get(item.category) ?? 0) + item.quantity);
    }
    ledger.set(wh.id, stock);
  }
  return ledger;
}

/**
 * Determines whether a destination requires a flood-fording capable vehicle
 * based on authoritative access conditions and water depth.
 */
export function requiresFloodCapableVehicle(
  destination: AffectedLocation
): boolean {
  return (
    destination.accessCondition === "boat_or_amphibious" ||
    destination.accessCondition === "high_clearance_only" ||
    destination.accessCondition === "corridor_flooded" ||
    destination.waterDepthCm > 55
  );
}

export interface FeasibleCandidate {
  warehouseId: string;
  vehicleId: string;
  departureOffsetMinutes: number;
  route: ShortestRouteResult;
  arrivalMinute: number;
}

/**
 * Selects the earliest-arriving feasible (warehouse, vehicle, open-route) tuple
 * for a given request without violating flood-fording or delivery-window limits.
 */
export function selectBestFeasibleCandidate(
  req: EmergencyRequest,
  destination: AffectedLocation,
  state: AuthoritativeScenarioState,
  inventoryLedger: Map<string, Map<SupplyCategory, number>>,
  eligibleVehicles: FleetVehicle[],
  getVehicleNextFreeMinute: (vehicleId: string) => number
): FeasibleCandidate | null {
  const needsFloodCapable = requiresFloodCapableVehicle(destination);
  const sortedWarehouses = [...state.warehouses].sort((a, b) =>
    a.id.localeCompare(b.id)
  );

  let best: (FeasibleCandidate & { homeBonus: number }) | null = null;

  for (const wh of sortedWarehouses) {
    const whStock = inventoryLedger.get(wh.id);
    if (!whStock) continue;

    const hasNeededStock = req.requestedSupplies.some(
      (s) => (whStock.get(s.category) ?? 0) > 0
    );
    if (!hasNeededStock) continue;

    for (const veh of eligibleVehicles) {
      if (needsFloodCapable && !veh.floodFordingCapable) continue;

      const route = findShortestOpenRoute(
        wh.id,
        destination.id,
        state.routeSegments,
        veh.floodFordingCapable
      );
      if (!route) continue;

      const departureOffset = getVehicleNextFreeMinute(veh.id);
      const arrivalMinute = departureOffset + route.totalDurationMinutes;
      if (arrivalMinute > state.maxDeliveryWindowMinutes) continue;

      const homeBonus = veh.homeWarehouseId === wh.id ? 0 : 1;

      if (
        !best ||
        arrivalMinute < best.arrivalMinute ||
        (arrivalMinute === best.arrivalMinute && homeBonus < best.homeBonus) ||
        (arrivalMinute === best.arrivalMinute &&
          homeBonus === best.homeBonus &&
          wh.id.localeCompare(best.warehouseId) < 0)
      ) {
        best = {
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

  if (!best) return null;
  return {
    warehouseId: best.warehouseId,
    vehicleId: best.vehicleId,
    departureOffsetMinutes: best.departureOffsetMinutes,
    route: best.route,
    arrivalMinute: best.arrivalMinute,
  };
}

export interface PackedLegCargo {
  cargo: CargoLineItem[];
  unfulfilledItems: CargoLineItem[];
  allocations: WarehouseAllocationSummary[];
  totalLoadedKg: number;
}

/**
 * Greedily packs requested supplies in life-safety priority order while
 * enforcing warehouse stock conservation and vehicle payload capacity.
 */
export function packCargoForLeg(
  req: EmergencyRequest,
  warehouse: Warehouse,
  vehicle: FleetVehicle,
  whStock: Map<SupplyCategory, number>,
  unitWeightKgByCategory: Record<SupplyCategory, number>
): PackedLegCargo {
  const orderedSupplies = [...req.requestedSupplies].sort(
    (a, b) => SUPPLY_PRIORITY_RANK[a.category] - SUPPLY_PRIORITY_RANK[b.category]
  );

  let remainingCapacityKg = vehicle.maxCapacityKg;
  let totalLoadedKg = 0;
  const cargo: CargoLineItem[] = [];
  const unfulfilledItems: CargoLineItem[] = [];
  const allocations: WarehouseAllocationSummary[] = [];

  for (const supply of orderedSupplies) {
    const unitWeight = unitWeightKgByCategory[supply.category] ?? 1;
    const availableQty = whStock.get(supply.category) ?? 0;
    const maxFitByWeight =
      unitWeight > 0
        ? Math.floor(remainingCapacityKg / unitWeight)
        : supply.quantity;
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

      allocations.push({
        warehouseId: warehouse.id,
        warehouseCode: warehouse.code,
        warehouseName: warehouse.name,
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

  return {
    cargo,
    unfulfilledItems,
    allocations,
    totalLoadedKg,
  };
}

/**
 * Computes critical-request coverage metrics from planned legs and unmet demand.
 */
export function computeCriticalDemandCoverage(
  requests: EmergencyRequest[],
  legs: PlannedDispatchLeg[],
  unmetDemand: UnmetDemandItem[]
): CriticalDemandCoverage {
  const totalCriticalRequests = requests.filter(
    (r) => r.urgency === "critical"
  ).length;
  const unmetCriticalIds = new Set(
    unmetDemand.filter((u) => u.urgency === "critical").map((u) => u.requestId)
  );
  const coveredCriticalIds = new Set(
    legs
      .filter((l) => {
        const req = requests.find((r) => r.id === l.requestId);
        return req?.urgency === "critical";
      })
      .map((l) => l.requestId)
  );

  let fullyCoveredCritical = 0;
  let partiallyCoveredCritical = 0;
  for (const cid of coveredCriticalIds) {
    if (unmetCriticalIds.has(cid)) {
      partiallyCoveredCritical += 1;
    } else {
      fullyCoveredCritical += 1;
    }
  }
  const uncoveredCritical = Math.max(
    0,
    totalCriticalRequests - fullyCoveredCritical - partiallyCoveredCritical
  );

  return {
    totalCriticalRequests,
    fullyCoveredCritical,
    partiallyCoveredCritical,
    uncoveredCritical,
    coveragePct:
      totalCriticalRequests > 0
        ? Math.round(
            ((fullyCoveredCritical + partiallyCoveredCritical * 0.5) /
              totalCriticalRequests) *
              100
          )
        : 100,
  };
}
