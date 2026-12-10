import type { FleetVehicle, SupplyCategory, UrgencyLevel } from "@/lib/types";
import type {
  AuthoritativeScenarioState,
  CandidateDeliveryPlan,
  CargoLineItem,
  VerificationResult,
} from "@/lib/verifier";

export interface PlannedRouteDetail {
  legId: string;
  warehouseId: string;
  warehouseCode: string;
  destinationId: string;
  destinationName: string;
  segmentIds: string[];
  segmentNames: string[];
  totalDistanceKm: number;
  estimatedMinutes: number;
}

export interface WarehouseAllocationSummary {
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  category: SupplyCategory;
  label: string;
  allocatedQuantity: number;
  unit: string;
  remainingQuantity: number;
}

export interface VehicleAssignmentSummary {
  legId: string;
  vehicleId: string;
  callsign: string;
  vehicleType: string;
  requestId: string;
  destinationName: string;
  payloadKg: number;
  maxCapacityKg: number;
  departureOffsetMinutes: number;
  estimatedMinutes: number;
}

export interface UnmetDemandItem {
  requestId: string;
  locationId: string;
  locationName: string;
  urgency: UrgencyLevel;
  reason: string;
  unfulfilledItems: CargoLineItem[];
}

export interface CriticalDemandCoverage {
  totalCriticalRequests: number;
  fullyCoveredCritical: number;
  partiallyCoveredCritical: number;
  uncoveredCritical: number;
  coveragePct: number;
}

export interface DispatchPlannerResult {
  plan: CandidateDeliveryPlan;
  verification: VerificationResult;
  assignedVehicles: VehicleAssignmentSummary[];
  warehouseAllocations: WarehouseAllocationSummary[];
  deliveryRoutes: PlannedRouteDetail[];
  unmetDemand: UnmetDemandItem[];
  criticalDemandCoverage: CriticalDemandCoverage;
  totalPlannedDeliveries: number;
  planningDurationMs: number;
  planningWarnings: string[];
}

export interface PlannerRunOptions {
  /** Optional custom scenario state; defaults to authoritative River Basin Flood state */
  scenarioState?: AuthoritativeScenarioState;
  /** Optional fixed timestamp for deterministic verification */
  verifiedAt?: string;
  /** Optional deterministic plan ID override */
  planId?: string;
  /** Optional pre-filtered eligible vehicles from Fleet Specialist */
  preFilteredVehicles?: FleetVehicle[];
  /** Optional closed segment IDs from Hazard Specialist */
  closedSegmentIds?: string[];
  /** Optional weather-restricted segment IDs requiring flood-capable vehicles */
  floodRestrictedSegmentIds?: string[];
}
