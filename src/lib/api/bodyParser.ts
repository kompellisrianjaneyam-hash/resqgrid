import { NextResponse } from "next/server";

export type BoundedJsonResult =
  | { ok: true; data: unknown }
  | { ok: false; response: NextResponse };

/**
 * Reads and parses a JSON request body while enforcing a strict UTF-8 byte
 * limit on the actual received payload (not trusting Content-Length alone).
 */
export async function readJsonBodyWithLimit(
  request: Request,
  maxBytes: number
): Promise<BoundedJsonResult> {
  const rawText = await request.text();
  const byteLength = Buffer.byteLength(rawText, "utf8");

  if (byteLength > maxBytes) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: `Request payload exceeds ${maxBytes} byte limit.` },
        { status: 413 }
      ),
    };
  }

  try {
    return { ok: true, data: JSON.parse(rawText) as unknown };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Malformed JSON request body." },
        { status: 400 }
      ),
    };
  }
}
