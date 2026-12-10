export {
  FLOOD_DEPTH_THRESHOLD_BY_SEVERITY,
  MIN_DISPATCH_FUEL_PCT,
  TURNAROUND_BUFFER_MINUTES,
  VerifierErrorCodeSchema,
  getFloodDepthThresholdCm,
} from "./types";
export type {
  AuthoritativeScenarioState,
  CandidateDeliveryPlan,
  CargoLineItem,
  PlannedDispatchLeg,
  RouteSegmentRef,
  VerificationCheckItem,
  VerificationResult,
  VerificationViolation,
  VerificationWarning,
  VerifierErrorCode,
} from "./types";

export { verifyCandidatePlan } from "./engine";
export type { VerifyPlanOptions } from "./engine";
export {
  AUTHORITATIVE_ROUTE_SEGMENTS,
  buildAuthoritativeScenarioState,
} from "./scenarioState";
export {
  DEMO_PLAN_FIXTURES,
  INVALID_PLAN_FIXTURES,
  VALID_FEASIBLE_PLAN,
} from "./fixtures";
export type { InvalidFixtureKey, PlanScenarioFixture } from "./fixtures";
export { createDecisionReceiptFromVerification } from "./receipts";
export type { SessionDecisionReceipt } from "./receipts";

export const PLANGUARD_MODULE_STATUS = "ENFORCED_DETERMINISTIC" as const;
