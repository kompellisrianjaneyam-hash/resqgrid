export type {
  CriticalDemandCoverage,
  DispatchPlannerResult,
  PlannedRouteDetail,
  PlannerRunOptions,
  UnmetDemandItem,
  VehicleAssignmentSummary,
  WarehouseAllocationSummary,
} from "./types";

export {
  cloneInventoryLedger,
  computeCriticalDemandCoverage,
  packCargoForLeg,
  requiresFloodCapableVehicle,
  selectBestFeasibleCandidate,
  SUPPLY_PRIORITY_RANK,
} from "./allocation";
export type { FeasibleCandidate, PackedLegCargo } from "./allocation";
export { findShortestOpenRoute } from "./router";
export type { ShortestRouteResult } from "./router";
export {
  generateDeterministicDispatchPlan,
  sortRequestsByPriority,
} from "./engine";

export const PLANNER_MODULE_STATUS = "ACTIVE_DETERMINISTIC" as const;
