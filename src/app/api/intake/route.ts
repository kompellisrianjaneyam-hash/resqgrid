import { NextResponse } from "next/server";
import { RawIntakeSubmissionSchema } from "@/lib/intake";
import { processEmergencyIntakeReport } from "@/lib/intake/geminiExtractor";

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const parsed = RawIntakeSubmissionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid intake submission.",
          issues: parsed.error.issues.map((i) => i.message),
        },
        { status: 400 }
      );
    }

    const result = await processEmergencyIntakeReport(parsed.data.rawText);
    return NextResponse.json(result, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Unable to process emergency intake request." },
      { status: 400 }
    );
  }
}
