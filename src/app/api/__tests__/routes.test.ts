import { describe, expect, it, vi } from "vitest";
import type { Firestore } from "firebase-admin/firestore";
import { GET as firebaseStatusGet } from "@/app/api/firebase/status/route";
import { GET as healthGet } from "@/app/api/health/route";
import { POST as intakePost } from "@/app/api/intake/route";
import { POST as approvePost } from "@/app/api/plans/approve/route";
import { GET as receiptsGet, POST as receiptsPost } from "@/app/api/receipts/route";
import { POST as requestsPost } from "@/app/api/requests/route";
import { POST as simulationPost } from "@/app/api/simulation/route";
import { approveVerifiedPlan } from "@/lib/firebase/repository";
import { INVALID_PLAN_FIXTURES, VALID_FEASIBLE_PLAN } from "@/lib/verifier";

vi.mock("@/lib/firebase/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/firebase/server")>();
  return {
    ...actual,
    getAdminFirestore: () => null,
    authorizeCoordinatorRequest: vi.fn(async (authHeader: string | null) => {
      if (authHeader === "Bearer valid-coord-token") {
        return {
          ok: true as const,
          coordinator: {
            uid: "coord-test-01",
            email: "coord@resqgrid.org",
            role: "coordinator" as const,
          },
        };
      }
      return {
        ok: false as const,
        status: 401 as const,
        error: "Missing or invalid Authorization Bearer token.",
      };
    }),
  };
});

describe("API Route Handlers Integration", () => {
  it("GET /api/health returns 200 ok without exposing secrets", async () => {
    const res = await healthGet();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ status: "ok", service: "resqgrid" });
  });

  it("POST /api/intake rejects malformed input (400) and processes valid report via fallback (200)", async () => {
    const badReq = new Request("http://localhost/api/intake", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rawText: "hi" }),
    });
    const badRes = await intakePost(badReq);
    expect(badRes.status).toBe(400);

    const goodReq = new Request("http://localhost/api/intake", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rawText:
          "Riverside School Camp (Sector N3): 200 evacuees need 120 potable water cases urgently.",
      }),
    });
    const goodRes = await intakePost(goodReq);
    expect(goodRes.status).toBe(200);
    const data = await goodRes.json();
    expect(data.validationStatus).toBe("validated");
    expect(data.validatedRequest?.locationId).toBe("loc-04");
  });

  it("POST /api/plans/approve enforces 401 unauthorized, 400 malformed, 422 invalid plan, and 200 valid plan", async () => {
    const unauthReq = new Request("http://localhost/api/plans/approve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan: VALID_FEASIBLE_PLAN }),
    });
    const unauthRes = await approvePost(unauthReq);
    expect(unauthRes.status).toBe(401);

    const malformedReq = new Request("http://localhost/api/plans/approve", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer valid-coord-token",
      },
      body: JSON.stringify({ plan: { planId: "" } }),
    });
    const malformedRes = await approvePost(malformedReq);
    expect(malformedRes.status).toBe(400);

    const invalidPlanReq = new Request("http://localhost/api/plans/approve", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer valid-coord-token",
      },
      body: JSON.stringify({ plan: INVALID_PLAN_FIXTURES.closed_bridge.plan }),
    });
    const invalidPlanRes = await approvePost(invalidPlanReq);
    expect(invalidPlanRes.status).toBe(422);

    const validReq = new Request("http://localhost/api/plans/approve", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer valid-coord-token",
      },
      body: JSON.stringify({ plan: VALID_FEASIBLE_PLAN }),
    });
    const validRes = await approvePost(validReq);
    expect(validRes.status).toBe(200);
    const validBody = await validRes.json();
    expect(validBody.ok).toBe(true);
    expect(validBody.receipt.coordinatorApproval.approvedByEmail).toBe(
      "coord@resqgrid.org"
    );
  });

  it("GET & POST /api/receipts enforce auth and VerifierErrorCodeSchema validation", async () => {
    const unauthGet = await receiptsGet(
      new Request("http://localhost/api/receipts")
    );
    expect(unauthGet.status).toBe(401);

    const authGet = await receiptsGet(
      new Request("http://localhost/api/receipts", {
        headers: { Authorization: "Bearer valid-coord-token" },
      })
    );
    expect(authGet.status).toBe(200);

    const badCodePost = await receiptsPost(
      new Request("http://localhost/api/receipts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-coord-token",
        },
        body: JSON.stringify({
          receiptId: "RCP-1",
          planId: "PLN-1",
          verificationId: "PGV-1",
          timestamp: "2026-12-10T15:00:00Z",
          candidatePlanRef: "Test Plan",
          outcome: "REJECTED",
          passedChecks: [],
          totalChecksCount: 9,
          violations: [
            {
              code: "UNKNOWN_FAKE_CODE",
              severity: "critical",
              affectedEntity: "veh-01",
              message: "Invalid code",
            },
          ],
          summary: "Rejected",
        }),
      })
    );
    expect(badCodePost.status).toBe(400);
  });

  it("POST /api/intake rejects oversized payload (413) and malformed JSON (400)", async () => {
    const oversizedReq = new Request("http://localhost/api/intake", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rawText: "A".repeat(17 * 1024) }),
    });
    const oversizedRes = await intakePost(oversizedReq);
    expect(oversizedRes.status).toBe(413);

    const malformedJsonReq = new Request("http://localhost/api/intake", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad json",
    });
    const malformedJsonRes = await intakePost(malformedJsonReq);
    expect(malformedJsonRes.status).toBe(400);
  });

  it("GET /api/firebase/status returns configuration booleans without leaking secrets", async () => {
    const res = await firebaseStatusGet();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(typeof body.clientConfigured).toBe("boolean");
    expect(typeof body.serverConfigured).toBe("boolean");
    expect(Array.isArray(body.missingClientEnvVars)).toBe(true);
    expect(Array.isArray(body.missingServerEnvVars)).toBe(true);
  });

  it("POST /api/requests enforces 401 unauthorized, 400 malformed, and 200 valid", async () => {
    const unauth = await requestsPost(
      new Request("http://localhost/api/requests", {
        method: "POST",
        body: JSON.stringify({}),
      })
    );
    expect(unauth.status).toBe(401);

    const bad = await requestsPost(
      new Request("http://localhost/api/requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-coord-token",
        },
        body: JSON.stringify({ id: "" }),
      })
    );
    expect(bad.status).toBe(400);

    const good = await requestsPost(
      new Request("http://localhost/api/requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-coord-token",
        },
        body: JSON.stringify({
          id: "REQ-INT-1",
          locationId: "loc-04",
          locationName: "Riverside School Camp",
          sector: "Sector N3",
          urgency: "critical",
          status: "pending_verification",
          peopleImpacted: 200,
          reportedAt: "15:30 IST",
          notes: "Water needed",
          requestedSupplies: [
            {
              category: "potable_water",
              label: "Potable Water Cases",
              quantity: 50,
              unit: "cases",
            },
          ],
        }),
      })
    );
    expect(good.status).toBe(200);
  });

  it("POST /api/simulation enforces 401 unauthorized, 400 malformed, and 200 valid", async () => {
    const unauth = await simulationPost(
      new Request("http://localhost/api/simulation", {
        method: "POST",
        body: JSON.stringify({}),
      })
    );
    expect(unauth.status).toBe(401);

    const bad = await simulationPost(
      new Request("http://localhost/api/simulation", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-coord-token",
        },
        body: JSON.stringify({ type: "UNKNOWN_EVENT" }),
      })
    );
    expect(bad.status).toBe(400);

    const good = await simulationPost(
      new Request("http://localhost/api/simulation", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-coord-token",
        },
        body: JSON.stringify({
          id: "EVT-SIM-1",
          type: "EAST_CAUSEWAY_BRIDGE_CLOSED",
          label: "East Causeway Bridge Closed",
          detail: "Bridge submerged at 140 cm.",
          triggeredAt: "2026-12-10T15:30:00Z",
        }),
      })
    );
    expect(good.status).toBe(200);
  });

  it("approveVerifiedPlan returns 409 PLAN_ALREADY_APPROVED when plan already exists in Firestore", async () => {
    const mockDb = {
      collection: () => ({
        doc: () => ({}),
      }),
      runTransaction: async (
        fn: (tx: {
          get: () => Promise<{ exists: boolean }>;
          set: () => void;
        }) => Promise<void>
      ) => {
        await fn({
          get: async () => ({ exists: true }),
          set: () => undefined,
        });
      },
    } as unknown as Firestore;

    const res = await approveVerifiedPlan(
      VALID_FEASIBLE_PLAN,
      { uid: "coord-01", email: "coord@resqgrid.org", role: "coordinator" },
      { db: mockDb, verifiedAt: "2026-12-10T15:35:00Z" }
    );

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(409);
      expect(res.error).toContain("already been approved");
    }
  });
});
