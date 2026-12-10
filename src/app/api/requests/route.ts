import { NextResponse } from "next/server";
import { z } from "zod";
import { SupplyCategorySchema, UrgencyLevelSchema } from "@/lib/intake";
import { persistEmergencyRequest } from "@/lib/firebase/repository";
import { authorizeCoordinatorRequest } from "@/lib/firebase/server";

const PersistRequestSchema = z.object({
  id: z.string().trim().min(1).max(40),
  locationId: z.string().trim().min(1).max(40),
  locationName: z.string().trim().min(1).max(120),
  sector: z.string().trim().min(1).max(40),
  urgency: UrgencyLevelSchema,
  status: z.enum([
    "pending_verification",
    "verified_queued",
    "dispatched_sim",
    "blocked_corridor",
  ]),
  peopleImpacted: z.number().int().positive().max(500000),
  reportedAt: z.string().trim().min(1).max(60),
  notes: z.string().trim().min(1).max(500),
  requestedSupplies: z
    .array(
      z.object({
        category: SupplyCategorySchema,
        label: z.string().trim().min(1).max(80),
        quantity: z.number().int().positive().max(10000),
        unit: z.string().trim().min(1).max(24),
      })
    )
    .min(1),
});

export async function POST(request: Request) {
  const auth = await authorizeCoordinatorRequest(
    request.headers.get("authorization")
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body: unknown = await request.json();
    const parsed = PersistRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid emergency request payload." },
        { status: 400 }
      );
    }

    const res = await persistEmergencyRequest(parsed.data, auth.coordinator);
    return NextResponse.json(res, { status: 200 });
  } catch (err) {
    console.error(
      "[api/requests] Persistence failed:",
      err instanceof Error ? err.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Failed to persist emergency request." },
      { status: 500 }
    );
  }
}
