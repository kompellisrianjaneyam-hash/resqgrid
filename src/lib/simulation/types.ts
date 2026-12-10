import type { DisasterScenarioMeta } from "@/lib/types";
import type { DispatchPlannerResult } from "@/lib/planner";
import type { AuthoritativeScenarioState } from "@/lib/verifier";

export type DisruptionEventType =
  | "EAST_CAUSEWAY_BRIDGE_CLOSED"
  | "VEHICLE_BREAKDOWN"
  | "NEW_CRITICAL_MEDICAL_REQUEST";

export interface DisruptionEventRecord {
  id: string;
  type: DisruptionEventType;
  label: string;
  detail: string;
  triggeredAt: string;
}

export interface StabilityMetrics {
  previousAssignmentCount: number;
  preservedAssignments: number;
  changedAssignments: number;
  removedAssignments: number;
  newlyAssignedDeliveries: number;
  preservedPct: number;
}

export type AssignmentChangeKind =
  | "preserved"
  | "reassigned"
  | "removed"
  | "new";

export interface AssignmentComparisonItem {
  requestId: string;
  locationName: string;
  changeKind: AssignmentChangeKind;
  previousSummary?: string;
  revisedSummary?: string;
  reason: string;
}

export interface SimulationStateSnapshot {
  cycle: number;
  scenarioState: AuthoritativeScenarioState;
  activeEvents: DisruptionEventRecord[];
  initialPlanResult: DispatchPlannerResult | null;
  currentPlanResult: DispatchPlannerResult | null;
  lastStability: StabilityMetrics | null;
  comparisons: AssignmentComparisonItem[];
  usedFallbackPlanner: boolean;
  replanMode: "INITIAL" | "MINIMAL_REPAIR" | "FULL_FALLBACK";
}

export interface SimulationClockState {
  scenarioId: string;
  tickIndex: number;
  simulatedIsoTime: string;
  isLiveTrackingImplemented: false;
}

export interface ScenarioSimulationContract {
  readonly status: "active_deterministic";
  getScenarioMeta(): DisasterScenarioMeta;
  getClockState(): SimulationClockState;
}
