export type {
  AssignmentChangeKind,
  AssignmentComparisonItem,
  DisruptionEventRecord,
  DisruptionEventType,
  ScenarioSimulationContract,
  SimulationClockState,
  SimulationStateSnapshot,
  StabilityMetrics,
} from "./types";

export {
  applyDisruptionEvent,
  createInitialSimulationSnapshot,
  createInitialSimulationState,
  generateSimulationInitialPlan,
  runStabilityAwareReplan,
} from "./engine";
export type { ReplanOptions } from "./engine";

export const SIMULATION_MODULE_STATUS = "ACTIVE_DETERMINISTIC" as const;
