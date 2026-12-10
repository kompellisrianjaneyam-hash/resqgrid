import type { Firestore } from "firebase-admin/firestore";
import { z } from "zod";
import type { EmergencyRequest } from "@/lib/types";
import type { DisruptionEventRecord } from "@/lib/simulation";
import {
  VerifierErrorCodeSchema,
  buildAuthoritativeScenarioState,
  verifyCandidatePlan,
} from "@/lib/verifier";
import type {
  CandidateDeliveryPlan,
  VerificationResult,
} from "@/lib/verifier";
import type { CoordinatorIdentity } from "./server";
import { getAdminFirestore } from "./server";
import {
  SCENARIO_VERSION,
  buildPersistedReceiptRecord,
} from "./receiptTypes";
import type {
  CoordinatorApprovalInfo,
  PersistedDecisionReceipt,
} from "./receiptTypes";

export {
  SCENARIO_VERSION,
  buildPersistedReceiptRecord,
};
export type { CoordinatorApprovalInfo, PersistedDecisionReceipt };

export async function persistDecisionReceiptToFirestore(
  receipt: PersistedDecisionReceipt,
  db: Firestore | null = getAdminFirestore()
): Promise<{ persisted: boolean; receipt: PersistedDecisionReceipt }> {
  if (!db) {
    return {
      persisted: false,
      receipt: { ...receipt, storageSource: "session_local" },
    };
  }

  const docId = `${receipt.receiptId}_${receipt.verificationId}`;
  await db.collection("decision_receipts").doc(docId).set({
    ...receipt,
    storageSource: "firestore",
  });

  return {
    persisted: true,
    receipt: { ...receipt, storageSource: "firestore" },
  };
}

const PersistedDecisionReceiptSchema = z.object({
  receiptId: z.string().min(1),
  planId: z.string().min(1),
  verificationId: z.string().min(1),
  timestamp: z.string().min(1),
  candidatePlanRef: z.string().min(1),
  outcome: z.enum(["PASS", "REJECTED"]),
  passedChecks: z.array(
    z.object({
      id: z.string(),
      ruleCode: z.string(),
      ruleName: z.string(),
      status: z.enum(["passed", "failed", "warning"]),
      detail: z.string(),
    })
  ),
  totalChecksCount: z.number().int().positive(),
  violations: z.array(
    z.object({
      code: VerifierErrorCodeSchema,
      severity: z.enum(["critical", "error"]),
      affectedEntity: z.string(),
      message: z.string(),
    })
  ),
  summary: z.string().min(1),
  scenarioVersion: z.string().min(1),
  coordinatorApproval: z
    .object({
      approved: z.boolean(),
      approvedByUid: z.string().min(1),
      approvedByEmail: z.string().min(1),
      approvedAt: z.string().min(1),
    })
    .nullable(),
});

export async function listPersistedDecisionReceipts(
  limitCount = 50,
  db: Firestore | null = getAdminFirestore()
): Promise<{ available: boolean; receipts: PersistedDecisionReceipt[] }> {
  if (!db) {
    return { available: false, receipts: [] };
  }

  const snap = await db
    .collection("decision_receipts")
    .orderBy("timestamp", "desc")
    .limit(limitCount)
    .get();

  const receipts: PersistedDecisionReceipt[] = [];
  for (const doc of snap.docs) {
    const parsed = PersistedDecisionReceiptSchema.safeParse(doc.data());
    if (parsed.success) {
      receipts.push({
        ...parsed.data,
        storageSource: "firestore",
      });
    }
  }

  return { available: true, receipts };
}

export type PlanApprovalResult =
  | {
      ok: true;
      persisted: boolean;
      verification: VerificationResult;
      receipt: PersistedDecisionReceipt;
    }
  | {
      ok: false;
      status: 409 | 422;
      error: string;
      verification?: VerificationResult;
    };

/**
 * Independently re-verifies the candidate plan on the server (never trusting
 * client-supplied approval or validity flags) and atomically records the
 * approved plan + decision receipt via a Firestore transaction when available.
 */
export async function approveVerifiedPlan(
  plan: CandidateDeliveryPlan,
  coordinator: CoordinatorIdentity,
  options?: {
    db?: Firestore | null;
    verifiedAt?: string;
  }
): Promise<PlanApprovalResult> {
  const verifiedAt = options?.verifiedAt ?? new Date().toISOString();
  const state = buildAuthoritativeScenarioState();

  // Never trust client-supplied acceptance; always re-verify on the server
  const verification = verifyCandidatePlan(plan, {
    scenarioState: state,
    verifiedAt,
  });

  if (!verification.accepted) {
    return {
      ok: false,
      status: 422,
      error: `Plan ${plan.planId} failed server-side PlanGuard verification and cannot be approved.`,
      verification,
    };
  }

  const approval: CoordinatorApprovalInfo = {
    approved: true,
    approvedByUid: coordinator.uid,
    approvedByEmail: coordinator.email,
    approvedAt: verifiedAt,
  };

  const db = options?.db !== undefined ? options.db : getAdminFirestore();
  if (!db) {
    const localReceipt = buildPersistedReceiptRecord(
      plan,
      verification,
      approval,
      "session_local"
    );
    return {
      ok: true,
      persisted: false,
      verification,
      receipt: localReceipt,
    };
  }

  const firestoreReceipt = buildPersistedReceiptRecord(
    plan,
    verification,
    approval,
    "firestore"
  );

  try {
    await db.runTransaction(async (tx) => {
      const planRef = db.collection("approved_plans").doc(plan.planId);
      const existingPlan = await tx.get(planRef);
      if (existingPlan.exists) {
        throw new Error("PLAN_ALREADY_APPROVED");
      }

      const receiptRef = db
        .collection("decision_receipts")
        .doc(`${firestoreReceipt.receiptId}_${verification.verificationId}`);

      tx.set(planRef, {
        planId: plan.planId,
        scenarioId: plan.scenarioId,
        scenarioVersion: SCENARIO_VERSION,
        verificationId: verification.verificationId,
        legCount: plan.legs.length,
        legs: plan.legs,
        coordinatorApproval: approval,
      });

      tx.set(receiptRef, firestoreReceipt);
    });

    return {
      ok: true,
      persisted: true,
      verification,
      receipt: firestoreReceipt,
    };
  } catch (error) {
    if (error instanceof Error && error.message === "PLAN_ALREADY_APPROVED") {
      return {
        ok: false,
        status: 409,
        error: `Plan ${plan.planId} has already been approved in Firestore.`,
        verification,
      };
    }
    throw error;
  }
}

export async function persistEmergencyRequest(
  request: EmergencyRequest,
  coordinator: CoordinatorIdentity,
  db: Firestore | null = getAdminFirestore()
): Promise<{ persisted: boolean; duplicate: boolean }> {
  if (!db) {
    return { persisted: false, duplicate: false };
  }

  const docRef = db.collection("emergency_requests").doc(request.id);
  let duplicate = false;

  await db.runTransaction(async (tx) => {
    const existing = await tx.get(docRef);
    if (existing.exists) {
      duplicate = true;
      return;
    }
    tx.set(docRef, {
      ...request,
      scenarioVersion: SCENARIO_VERSION,
      persistedByUid: coordinator.uid,
      persistedAt: new Date().toISOString(),
    });
  });

  return { persisted: true, duplicate };
}

export async function persistSimulationEvent(
  event: DisruptionEventRecord,
  coordinator: CoordinatorIdentity,
  db: Firestore | null = getAdminFirestore()
): Promise<{ persisted: boolean }> {
  if (!db) {
    return { persisted: false };
  }

  await db
    .collection("simulation_events")
    .doc(event.id)
    .set({
      ...event,
      scenarioVersion: SCENARIO_VERSION,
      recordedByUid: coordinator.uid,
    });

  return { persisted: true };
}
