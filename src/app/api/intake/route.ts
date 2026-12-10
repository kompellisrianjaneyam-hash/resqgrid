import { NextResponse } from "next/server";
import { readJsonBodyWithLimit } from "@/lib/api/bodyParser";
import { RawIntakeSubmissionSchema } from "@/lib/intake";
import { processEmergencyIntakeReport } from "@/lib/intake/geminiExtractor";

const MAX_INTAKE_BODY_BYTES = 16 * 1024;

export async function POST(request: Request) {
  try {
    const bodyResult = await readJsonBodyWithLimit(
      request,
      MAX_INTAKE_BODY_BYTES
    );
    if (!bodyResult.ok) {
      return bodyResult.response;
    }

    const parsed = RawIntakeSubmissionSchema.safeParse(bodyResult.data);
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
  } catch (err) {
    console.error(
      "[api/intake] Processing failed:",
      err instanceof Error ? err.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Unable to process emergency intake request." },
      { status: 400 }
    );
  }
}
