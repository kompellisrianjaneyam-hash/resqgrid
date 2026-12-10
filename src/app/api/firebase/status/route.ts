import { NextResponse } from "next/server";
import {
  getFirebaseClientConfig,
  getMissingClientEnvVars,
} from "@/lib/firebase/config";
import {
  getMissingServerEnvVars,
  isFirebaseAdminConfigured,
} from "@/lib/firebase/server";

export async function GET() {
  return NextResponse.json({
    clientConfigured: getFirebaseClientConfig() !== null,
    missingClientEnvVars: getMissingClientEnvVars(),
    serverConfigured: isFirebaseAdminConfigured(),
    missingServerEnvVars: getMissingServerEnvVars(),
  });
}
