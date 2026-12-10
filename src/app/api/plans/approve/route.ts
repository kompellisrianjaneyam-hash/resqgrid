import { NextResponse } from "next/server";
import { z } from "zod";
import { SupplyCategorySchema } from "@/lib/intake";
import { approveVerifiedPlan } from "@/lib/firebase/repository";
import { authorizeCoordinatorRequest } from "@/lib/firebase/server";

const ApprovePlanBodySchema = z.object({
  plan: z.object({
    planId: z.string().trim().min(1).max(64),
    scenarioId: z.string().trim().min(1).max(80),
    label: z.string().trim().min(1).max(160),
    legs: z
      .array(
        z.object({
          legId: z.string().trim().min(1).max(40),
          requestId: z.string().trim().min(1).max(40),
          warehouseId: z.string().trim().min(1).max(40),
          destinationId: z.string().trim().min(1).max(40),
          vehicleId: z.string().trim().min(1).max(40),
          routeSegmentIds: z.array(z.string().trim().min(1)).min(1),
          departureOffsetMinutes: z.number().int().min(0).max(600),
          cargo: z
            .array(
              z.object({
                category: SupplyCategorySchema,
                label: z.string().trim().min(1).max(80),
                quantity: z.number().int().positive().max(10000),
                unit: z.string().trim().min(1).max(24),
              })
            )
            .min(1),
        })
      )
      .min(1),
  }),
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
    const parsed = ApprovePlanBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid candidate plan payload.",
          issues: parsed.error.issues.map((i) => i.message),
        },
        { status: 400 }
      );
    }

    const result = await approveVerifiedPlan(parsed.data.plan, auth.coordinator);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, verification: result.verification },
        { status: result.status }
      );
    }

    return NextResponse.json(result, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Failed to approve plan on server." },
      { status: 500 }
    );
  }
}
