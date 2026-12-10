export type NavSectionId =
  | "overview"
  | "live-operations"
  | "emergency-requests"
  | "inventory"
  | "fleet-management"
  | "planguard"
  | "decision-receipts"
  | "settings";

export type UrgencyLevel = "critical" | "high" | "moderate";

export type RequestStatus =
  | "pending_verification"
  | "verified_queued"
  | "dispatched_sim"
  | "blocked_corridor";

export type VehicleStatus =
  | "available"
  | "en_route_sim"
  | "staging"
  | "maintenance";

export type VehicleType =
  | "6x6 High-Clearance Truck"
  | "Amphibious Rescue Carrier"
  | "Cold-Chain Medical Van"
  | "Flatbed Utility Hauler"
  | "Swift-Water Transport"
  | "Heavy Relief Box Truck";

export type SupplyCategory =
  | "potable_water"
  | "medical_kits"
  | "emergency_rations"
  | "power_comms"
  | "shelter_blankets";

export interface SupplyAllocation {
  category: SupplyCategory;
  label: string;
  quantity: number;
  unit: string;
}

export interface Coordinates2D {
  /** Normalized 0..1000 horizontal map coordinate */
  x: number;
  /** Normalized 0..1000 vertical map coordinate */
  y: number;
  latLabel: string;
  lngLabel: string;
}

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  sector: string;
  elevationStatus: "elevated_dry" | "perimeter_watch";
  coordinates: Coordinates2D;
  inventory: SupplyAllocation[];
  totalUnitsAvailable: number;
  utilizationPct: number;
}

export interface AffectedLocation {
  id: string;
  code: string;
  name: string;
  sector: string;
  populationAffected: number;
  waterDepthCm: number;
  accessCondition: "passable" | "high_clearance_only" | "boat_or_amphibious" | "corridor_flooded";
  urgency: UrgencyLevel;
  coordinates: Coordinates2D;
}

export interface EmergencyRequest {
  id: string;
  locationId: string;
  locationName: string;
  sector: string;
  urgency: UrgencyLevel;
  status: RequestStatus;
  requestedSupplies: SupplyAllocation[];
  peopleImpacted: number;
  reportedAt: string;
  notes: string;
  assignedVehicleId?: string;
  sourceWarehouseId?: string;
}

export interface FleetVehicle {
  id: string;
  callsign: string;
  type: VehicleType;
  status: VehicleStatus;
  homeWarehouseId: string;
  assignedRequestId?: string;
  maxCapacityKg: number;
  currentLoadKg: number;
  fuelOrChargePct: number;
  floodFordingCapable: boolean;
  coordinates: Coordinates2D;
  corridorLabel: string;
}

export interface SimulatedRouteOverlay {
  id: string;
  fromWarehouseId: string;
  toLocationId: string;
  vehicleId: string;
  corridorName: string;
  status: "verified_sim" | "blocked_sim" | "candidate_sim";
  estimatedMinutes: number;
  waypoints: Array<{ x: number; y: number }>;
}

export interface VerificationConstraintCheck {
  id: string;
  ruleName: string;
  status: "passed" | "failed" | "warning";
  detail: string;
}

export interface PlanVerificationResult {
  planId: string;
  timestamp: string;
  verdict: "VERIFIED" | "REJECTED";
  summary: string;
  targetRequestIds: string[];
  vehicleId: string;
  warehouseId: string;
  checks: VerificationConstraintCheck[];
  isSimulated: true;
}

export interface PlanGuardSummary {
  engineState: "ENFORCED_SIMULATION" | "STANDBY";
  verifiedPlansCount: number;
  rejectedPlansCount: number;
  lastCheckedAt: string;
  latestResult: PlanVerificationResult;
  recentRejections: Array<{
    planId: string;
    timestamp: string;
    reasonCode: string;
    reasonDetail: string;
  }>;
  isSimulated: true;
}

export interface DecisionReceipt {
  receiptId: string;
  planId: string;
  timestamp: string;
  verdict: "VERIFIED" | "REJECTED";
  scenarioName: string;
  vehicleCallsign: string;
  destinationName: string;
  payloadSummary: string;
  constraintsPassed: number;
  constraintsTotal: number;
  hashPreview: string;
  isSimulated: true;
}

export type ActivityCategory = "INTAKE" | "PLANGUARD" | "FLEET" | "SCENARIO";

export interface ActivityEvent {
  id: string;
  timestamp: string;
  category: ActivityCategory;
  severity: "info" | "warning" | "critical" | "verified";
  title: string;
  description: string;
  referenceId?: string;
  isSimulated: true;
}

export interface OperationalNotification {
  id: string;
  timestamp: string;
  severity: "critical" | "warning" | "info";
  title: string;
  detail: string;
  read: boolean;
}

export interface DisasterScenarioMeta {
  id: string;
  name: string;
  incidentCode: string;
  operationalStatus: "CONTAINMENT ACTIVE" | "ELEVATED WATCH";
  telemetryMode: "SIMULATED_LOCAL_FIXTURE";
  regionLabel: string;
  lastSnapshotAt: string;
}

export interface SimulatedWeatherSeverity {
  scenarioId: string;
  floodSeverityLevel: "MODERATE" | "HIGH" | "SEVERE_CREST";
  rainfallRateMmHr: number;
  riverCrestMeters: number;
  windSpeedKts: number;
  closedCorridorsCount: number;
  advisorySummary: string;
  isSimulated: true;
}
