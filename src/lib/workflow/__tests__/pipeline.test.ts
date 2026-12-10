import { describe, expect, it } from "vitest";
import { generateDeterministicDispatchPlan } from "@/lib/planner";
import { buildPersistedReceiptRecord } from "@/lib/firebase/receiptTypes";
import { buildWorkflowPipelineSummary } from "@/lib/workflow/pipeline";

const FIXED_TS = "2026-12-10T14:30:00Z";

describe("End-to-End Logistics Workflow Pipeline Summary", () => {
  it("reflects pending allocation/approval before planning and completed stages after verification and approval", () => {
    const initialSummary = buildWorkflowPipelineSummary({
      validatedIntakeRequests: [],
      activePlanResult: null,
      receipts: [],
    });

    expect(initialSummary.stages).toHaveLength(12);
    expect(initialSummary.hasVerifiedPlan).toBe(false);
    expect(initialSummary.hasApprovedDelivery).toBe(false);
    expect(
      initialSummary.stages.find((s) => s.id === "allocation")?.status
    ).toBe("pending");

    const planResult = generateDeterministicDispatchPlan({
      verifiedAt: FIXED_TS,
    });
    const approvedReceipt = buildPersistedReceiptRecord(
      planResult.plan,
      planResult.verification,
      {
        approved: true,
        approvedByUid: "coord-01",
        approvedByEmail: "ops@resqgrid.org",
        approvedAt: FIXED_TS,
      },
      "firestore"
    );

    const completedSummary = buildWorkflowPipelineSummary({
      validatedIntakeRequests: [],
      activePlanResult: planResult,
      receipts: [approvedReceipt],
    });

    expect(completedSummary.hasVerifiedPlan).toBe(true);
    expect(completedSummary.hasApprovedDelivery).toBe(true);
    expect(completedSummary.approvedDeliveriesCount).toBe(1);
    expect(
      completedSummary.stages.find((s) => s.id === "planguard")?.status
    ).toBe("completed");
    expect(
      completedSummary.stages.find((s) => s.id === "approval")?.status
    ).toBe("completed");
    expect(
      completedSummary.stages.find((s) => s.id === "receipt")?.status
    ).toBe("completed");
  });
});
