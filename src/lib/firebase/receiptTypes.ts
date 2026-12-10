import type {
  CandidateDeliveryPlan,
  VerificationCheckItem,
  VerificationResult,
  VerificationViolation,
} from "@/lib/verifier";

export const SCENARIO_VERSION = "river-basin-flood-v1.0" as const;

export interface CoordinatorApprovalInfo {
  approved: boolean;
  approvedByUid: string;
  approvedByEmail: string;
  approvedAt: string;
}

export interface PersistedDecisionReceipt {
  receiptId: string;
  planId: string;
  verificationId: string;
  timestamp: string;
  candidatePlanRef: string;
  outcome: "PASS" | "REJECTED";
  passedChecks: VerificationCheckItem[];
  totalChecksCount: number;
  violations: VerificationViolation[];
  summary: string;
  scenarioVersion: string;
  coordinatorApproval: CoordinatorApprovalInfo | null;
  storageSource: "firestore" | "session_local";
}

export function buildPersistedReceiptRecord(
  plan: CandidateDeliveryPlan,
  verification: VerificationResult,
  approval: CoordinatorApprovalInfo | null,
  storageSource: "firestore" | "session_local" = "firestore"
): PersistedDecisionReceipt {
  const shortSuffix = verification.verificationId.replace("PGV-", "").slice(0, 6);
  const receiptId = approval
    ? `RCP-${shortSuffix}-APR`
    : `RCP-${shortSuffix}`;

  return {
    receiptId,
    planId: verification.planId,
    verificationId: verification.verificationId,
    timestamp: verification.verifiedAt,
    candidatePlanRef: `${plan.label} (${plan.legs.length} leg${plan.legs.length === 1 ? "" : "s"})`,
    outcome: verification.accepted ? "PASS" : "REJECTED",
    passedChecks: verification.checks.filter((c) => c.status === "passed"),
    totalChecksCount: verification.checks.length,
    violations: verification.violations,
    summary: verification.summary,
    scenarioVersion: SCENARIO_VERSION,
    coordinatorApproval: approval,
    storageSource,
  };
}
