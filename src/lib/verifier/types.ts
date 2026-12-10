import type {
  AffectedLocation,
  EmergencyRequest,
  FleetVehicle,
  SupplyCategory,
  Warehouse,
} from "@/lib/types";

export type VerifierErrorCode =
  | "INVALID_WAREHOUSE_REF"
  | "INVALID_VEHICLE_REF"
  | "INVALID_DESTINATION_REF"
  | "INVALID_REQUEST_REF"
  | "VEHICLE_UNAVAILABLE"
  | "VEHICLE_DOUBLE_BOOKED"
  | "VEHICLE_CAPACITY_EXCEEDED"
  | "INSUFFICIENT_WAREHOUSE_INVENTORY"
  | "ROUTE_DISCONNECTED"
  | "ROAD_OR_BRIDGE_CLOSED"
  | "SUPPLY_INCOMPATIBLE_WITH_DESTINATION"
  | "DELIVERY_UNFEASIBLE";

export interface CargoLineItem {
  category: SupplyCategory;
  label: string;
  quantity: number;
  unit: string;
  /** Authoritative unit weight in kg (recalculated by verifier if omitted via catalog) */
  unitWeightKg?: number;
}

export interface RouteSegmentRef {
  id: string;
  name: string;
  fromNodeId: string;
  toNodeId: string;
  distanceKm: number;
  estimatedMinutes: number;
  isClosed: boolean;
  closureReason?: string;
  maxWaterDepthCm: number;
  requiresFloodCapable: boolean;
}

export interface PlannedDispatchLeg {
  legId: string;
  requestId: string;
  warehouseId: string;
  destinationId: string;
  vehicleId: string;
  routeSegmentIds: string[];
  departureOffsetMinutes: number;
  /** Optional planner-claimed duration; verifier recalculates from route segments */
  claimedDurationMinutes?: number;
  /** Optional planner-claimed weight; verifier recalculates from authoritative weights */
  claimedPayloadWeightKg?: number;
  cargo: CargoLineItem[];
}

export interface CandidateDeliveryPlan {
  planId: string;
  scenarioId: string;
  label: string;
  /** Planner may claim validity; PlanGuard must ignore and verify independently */
  plannerClaimedValid?: boolean;
  legs: PlannedDispatchLeg[];
}

export interface VerificationCheckItem {
  id: string;
  ruleCode: string;
  ruleName: string;
  status: "passed" | "failed" | "warning";
  detail: string;
}

export interface VerificationViolation {
  code: VerifierErrorCode;
  severity: "critical" | "error";
  affectedEntity: string;
  message: string;
}

export interface VerificationWarning {
  code: string;
  affectedEntity: string;
  message: string;
}

export interface VerificationResult {
  accepted: boolean;
  verificationId: string;
  planId: string;
  verifiedAt: string;
  checks: VerificationCheckItem[];
  violations: VerificationViolation[];
  warnings: VerificationWarning[];
  summary: string;
}

export interface AuthoritativeScenarioState {
  scenarioId: string;
  warehouses: Warehouse[];
  vehicles: FleetVehicle[];
  locations: AffectedLocation[];
  requests: EmergencyRequest[];
  routeSegments: RouteSegmentRef[];
  /** Authoritative per-unit weight lookup (kg) by SupplyCategory */
  unitWeightKgByCategory: Record<SupplyCategory, number>;
  /** Max allowable delivery window in minutes for critical/high/moderate */
  maxDeliveryWindowMinutes: number;
}
