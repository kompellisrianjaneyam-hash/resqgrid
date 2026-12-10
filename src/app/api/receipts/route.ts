import { NextResponse } from "next/server";
import { z } from "zod";
import {
  SCENARIO_VERSION,
  listPersistedDecisionReceipts,
  persistDecisionReceiptToFirestore,
} from "@/lib/firebase/repository";
import type { PersistedDecisionReceipt } from "@/lib/firebase/repository";
import { authorizeCoordinatorRequest } from "@/lib/firebase/server";

const PersistReceiptSchema = z.object({
  receiptId: z.string().trim().min(1).max(64),
  planId: z.string().trim().min(1).max(64),
  verificationId: z.string().trim().min(1).max(64),
  timestamp: z.string().trim().min(1).max(64),
  candidatePlanRef: z.string().trim().min(1).max(200),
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
  totalChecksCount: z.number().int().positive().max(50),
  violations: z.array(
    z.object({
      code: z.string(),
      severity: z.enum(["critical", "error"]),
      affectedEntity: z.string(),
      message: z.string(),
    })
  ),
  summary: z.string().trim().min(1).max(400),
});

export async function GET(request: Request) {
  const auth = await authorizeCoordinatorRequest(
    request.headers.get("authorization")
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const res = await listPersistedDecisionReceipts(50);
    return NextResponse.json(res, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Unable to load persisted receipts from Firestore." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await authorizeCoordinatorRequest(
    request.headers.get("authorization")
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body: unknown = await request.json();
    const parsed = PersistReceiptSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid receipt payload." },
        { status: 400 }
      );
    }

    const receipt: PersistedDecisionReceipt = {
      receiptId: parsed.data.receiptId,
      planId: parsed.data.planId,
      verificationId: parsed.data.verificationId,
      timestamp: parsed.data.timestamp,
      candidatePlanRef: parsed.data.candidatePlanRef,
      outcome: parsed.data.outcome,
      passedChecks: parsed.data.passedChecks,
      totalChecksCount: parsed.data.totalChecksCount,
      violations: parsed.data.violations.map((v) => ({
        code: v.code as PersistedDecisionReceipt["violations"][number]["code"],
        severity: v.severity,
        affectedEntity: v.affectedEntity,
        message: v.message,
      })),
      summary: parsed.data.summary,
      scenarioVersion: SCENARIO_VERSION,
      coordinatorApproval: null,
      storageSource: "firestore",
    };

    const result = await persistDecisionReceiptToFirestore(receipt);
    return NextResponse.json(result, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Unable to persist decision receipt." },
      { status: 500 }
    );
  }
}
