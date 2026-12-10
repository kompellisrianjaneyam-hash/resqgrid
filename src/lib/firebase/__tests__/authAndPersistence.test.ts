import { describe, expect, it } from "vitest";
import {
  SCENARIO_VERSION,
  approveVerifiedPlan,
  buildPersistedReceiptRecord,
  listPersistedDecisionReceipts,
  persistDecisionReceiptToFirestore,
} from "@/lib/firebase/repository";
import { authorizeCoordinatorRequest } from "@/lib/firebase/server";
import {
  INVALID_PLAN_FIXTURES,
  VALID_FEASIBLE_PLAN,
  verifyCandidatePlan,
} from "@/lib/verifier";

const FIXED_TS = "2026-12-10T12:45:00Z";

describe("Firebase Coordinator Auth, Approval & Decision Receipts", () => {
  it("rejects missing or malformed Authorization headers with 401", async () => {
    const missing = await authorizeCoordinatorRequest(null);
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.status).toBe(401);

    const malformed = await authorizeCoordinatorRequest("Basic abc123");
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) expect(malformed.status).toBe(401);
  });

  it("rejects authenticated users lacking coordinator authorization with 403", async () => {
    const res = await authorizeCoordinatorRequest("Bearer valid-token", {
      tokenVerifier: async () => ({
        uid: "user-123",
        email: "viewer@example.org",
      }),
      allowedEmailsEnv: "lead@resqgrid.org",
    });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(403);
  });

  it("authorizes coordinators via role claim or allowlist", async () => {
    const byClaim = await authorizeCoordinatorRequest("Bearer coord-token", {
      tokenVerifier: async () => ({
        uid: "coord-01",
        email: "ops@resqgrid.org",
        role: "coordinator",
      }),
    });
    expect(byClaim.ok).toBe(true);
    if (byClaim.ok) {
      expect(byClaim.coordinator.uid).toBe("coord-01");
      expect(byClaim.coordinator.role).toBe("coordinator");
    }

    const byAllowlist = await authorizeCoordinatorRequest("Bearer allow-token", {
      tokenVerifier: async () => ({
        uid: "coord-02",
        email: "lead@resqgrid.org",
      }),
      allowedEmailsEnv: "lead@resqgrid.org,backup@resqgrid.org",
    });
    expect(byAllowlist.ok).toBe(true);
  });

  it("rejects server-side approval for invalid candidate plans (422) even if planner claimed valid", async () => {
    const res = await approveVerifiedPlan(
      INVALID_PLAN_FIXTURES.closed_bridge.plan,
      { uid: "coord-01", email: "ops@resqgrid.org", role: "coordinator" },
      { db: null, verifiedAt: FIXED_TS }
    );

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(422);
      expect(res.verification?.accepted).toBe(false);
    }
  });

  it("creates structured receipts with scenarioVersion and coordinatorApproval, falling back cleanly when Firestore is unavailable", async () => {
    const coordinator = {
      uid: "coord-01",
      email: "ops@resqgrid.org",
      role: "coordinator" as const,
    };

    const approvalResult = await approveVerifiedPlan(
      VALID_FEASIBLE_PLAN,
      coordinator,
      { db: null, verifiedAt: FIXED_TS }
    );

    expect(approvalResult.ok).toBe(true);
    if (approvalResult.ok) {
      expect(approvalResult.persisted).toBe(false);
      expect(approvalResult.receipt.scenarioVersion).toBe(SCENARIO_VERSION);
      expect(approvalResult.receipt.storageSource).toBe("session_local");
      expect(approvalResult.receipt.coordinatorApproval?.approved).toBe(true);
      expect(approvalResult.receipt.coordinatorApproval?.approvedByEmail).toBe(
        "ops@resqgrid.org"
      );
    }

    const verification = verifyCandidatePlan(VALID_FEASIBLE_PLAN, {
      verifiedAt: FIXED_TS,
    });
    const receipt = buildPersistedReceiptRecord(
      VALID_FEASIBLE_PLAN,
      verification,
      null,
      "session_local"
    );

    const persistFallback = await persistDecisionReceiptToFirestore(
      receipt,
      null
    );
    expect(persistFallback.persisted).toBe(false);
    expect(persistFallback.receipt.storageSource).toBe("session_local");

    const listFallback = await listPersistedDecisionReceipts(50, null);
    expect(listFallback.available).toBe(false);
    expect(listFallback.receipts).toEqual([]);
  });
});
