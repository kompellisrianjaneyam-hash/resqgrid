import type {
  CandidateDeliveryPlan,
  VerificationCheckItem,
  VerificationResult,
  VerificationViolation,
} from "./types";

export interface SessionDecisionReceipt {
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
  isSessionOnly: true;
}

export function createDecisionReceiptFromVerification(
  plan: CandidateDeliveryPlan,
  verification: VerificationResult
): SessionDecisionReceipt {
  const shortSuffix = verification.verificationId.replace("PGV-", "").slice(0, 6);
  return {
    receiptId: `RCP-${shortSuffix}`,
    planId: verification.planId,
    verificationId: verification.verificationId,
    timestamp: verification.verifiedAt,
    candidatePlanRef: `${plan.label} (${plan.legs.length} leg${plan.legs.length === 1 ? "" : "s"})`,
    outcome: verification.accepted ? "PASS" : "REJECTED",
    passedChecks: verification.checks.filter((c) => c.status === "passed"),
    totalChecksCount: verification.checks.length,
    violations: verification.violations,
    summary: verification.summary,
    isSessionOnly: true,
  };
}
