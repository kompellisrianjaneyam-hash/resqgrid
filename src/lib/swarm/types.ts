import type {
  AffectedLocation,
  FleetVehicle,
  SimulatedWeatherSeverity,
  SupplyCategory,
} from "@/lib/types";
import type { DispatchPlannerResult, ShortestRouteResult } from "@/lib/planner";
import type { AuthoritativeScenarioState } from "@/lib/verifier";

export type SpecialistDecisionStatus = "ACCEPTED" | "PARTIAL" | "REJECTED";

export interface SpecialistRejectionReason {
  entity: string;
  reason: string;
}

export interface SpecialistExecutionTrace {
  specialistId:
    | "hazard"
    | "supply"
    | "fleet"
    | "routing"
    | "orchestrator";
  specialistName: string;
  inputProcessed: string;
  decisionOrRecommendation: string;
  outputPassedToOrchestrator: string;
  status: SpecialistDecisionStatus;
  rejectedItems: SpecialistRejectionReason[];
  durationMs: number;
}

export interface HazardAssessment {
  weatherSeverity: SimulatedWeatherSeverity;
  floodDepthThresholdCm: number;
  closedSegmentIds: string[];
  closedSegmentNames: string[];
  floodRestrictedSegmentIds: string[];
  floodRestrictedLocationIds: string[];
  passableLocationIds: string[];
  trace: SpecialistExecutionTrace;
}

export interface SupplyCategoryBalance {
  category: SupplyCategory;
  label: string;
  totalAvailable: number;
  totalRequested: number;
  shortfall: number;
  status: "SUFFICIENT" | "SHORTAGE";
}

export interface SupplyAssessment {
  balances: SupplyCategoryBalance[];
  shortageCategories: SupplyCategory[];
  warehouseRecommendations: Array<{
    warehouseId: string;
    warehouseCode: string;
    totalUnits: number;
  }>;
  trace: SpecialistExecutionTrace;
}

export interface FleetAssessment {
  eligibleVehicles: FleetVehicle[];
  rejectedVehicles: Array<{
    vehicle: FleetVehicle;
    reason: string;
  }>;
  trace: SpecialistExecutionTrace;
}

export interface SafeRouteCandidate {
  warehouseId: string;
  destinationId: string;
  destinationName: string;
  floodCapableRequired: boolean;
  route: ShortestRouteResult;
}

export interface RoutingAssessment {
  safeRoutes: SafeRouteCandidate[];
  unreachableDestinations: Array<{
    location: AffectedLocation;
    reason: string;
  }>;
  trace: SpecialistExecutionTrace;
}

export interface SwarmCoordinationResult {
  coordinatedAt: string;
  totalCoordinationMs: number;
  hazardAssessment: HazardAssessment;
  supplyAssessment: SupplyAssessment;
  fleetAssessment: FleetAssessment;
  routingAssessment: RoutingAssessment;
  plannerResult: DispatchPlannerResult;
  specialistTraces: SpecialistExecutionTrace[];
  explanation: string;
}

export interface SwarmRunOptions {
  scenarioState?: AuthoritativeScenarioState;
  weatherSeverity?: SimulatedWeatherSeverity;
  verifiedAt?: string;
  planId?: string;
}
