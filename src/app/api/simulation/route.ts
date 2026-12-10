import { NextResponse } from "next/server";
import { z } from "zod";
import { persistSimulationEvent } from "@/lib/firebase/repository";
import { authorizeCoordinatorRequest } from "@/lib/firebase/server";

const SimulationEventSchema = z.object({
  id: z.string().trim().min(1).max(40),
  type: z.enum([
    "EAST_CAUSEWAY_BRIDGE_CLOSED",
    "VEHICLE_BREAKDOWN",
    "NEW_CRITICAL_MEDICAL_REQUEST",
  ]),
  label: z.string().trim().min(1).max(120),
  detail: z.string().trim().min(1).max(400),
  triggeredAt: z.string().trim().min(1).max(64),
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
    const parsed = SimulationEventSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid simulation event payload." },
        { status: 400 }
      );
    }

    const res = await persistSimulationEvent(parsed.data, auth.coordinator);
    return NextResponse.json(res, { status: 200 });
  } catch (err) {
    console.error(
      "[api/simulation] Persistence failed:",
      err instanceof Error ? err.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Failed to persist simulation event." },
      { status: 500 }
    );
  }
}
