import { cert, getApps, initializeApp } from "firebase-admin/app";
import type { App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import type { Firestore } from "firebase-admin/firestore";

export interface CoordinatorIdentity {
  uid: string;
  email: string;
  role: "coordinator";
}

export interface DecodedTokenLike {
  uid: string;
  email?: string;
  role?: unknown;
  coordinator?: unknown;
  admin?: unknown;
}

export type TokenVerifier = (idToken: string) => Promise<DecodedTokenLike>;

export function getMissingServerEnvVars(): string[] {
  const missing: string[] = [];
  if (!process.env.FIREBASE_PROJECT_ID?.trim()) {
    missing.push("FIREBASE_PROJECT_ID");
  }
  if (!process.env.FIREBASE_CLIENT_EMAIL?.trim()) {
    missing.push("FIREBASE_CLIENT_EMAIL");
  }
  if (!process.env.FIREBASE_PRIVATE_KEY?.trim()) {
    missing.push("FIREBASE_PRIVATE_KEY");
  }
  return missing;
}

export function isFirebaseAdminConfigured(): boolean {
  return getMissingServerEnvVars().length === 0;
}

export function getFirebaseAdminApp(): App | null {
  if (!isFirebaseAdminConfigured()) return null;

  const existing = getApps().find((a) => a.name === "resqgrid-admin");
  if (existing) return existing;

  const projectId = process.env.FIREBASE_PROJECT_ID!.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL!.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY!.replace(/\\n/g, "\n");

  return initializeApp(
    {
      credential: cert({ projectId, clientEmail, privateKey }),
      projectId,
    },
    "resqgrid-admin"
  );
}

export function getAdminFirestore(): Firestore | null {
  const app = getFirebaseAdminApp();
  if (!app) return null;
  return getFirestore(app);
}

export function isAuthorizedCoordinatorClaims(
  decoded: DecodedTokenLike,
  allowedEmailsEnv = process.env.RESQGRID_AUTHORIZED_COORDINATORS
): boolean {
  if (
    decoded.role === "coordinator" ||
    decoded.coordinator === true ||
    decoded.admin === true
  ) {
    return true;
  }

  if (allowedEmailsEnv && decoded.email) {
    const allowed = allowedEmailsEnv
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    if (allowed.includes(decoded.email.toLowerCase())) {
      return true;
    }
  }

  return false;
}

export type AuthResult =
  | { ok: true; coordinator: CoordinatorIdentity }
  | { ok: false; status: 401 | 403 | 503; error: string };

export async function authorizeCoordinatorRequest(
  authorizationHeader: string | null,
  options?: {
    tokenVerifier?: TokenVerifier;
    allowedEmailsEnv?: string;
  }
): Promise<AuthResult> {
  if (!authorizationHeader || !authorizationHeader.startsWith("Bearer ")) {
    return {
      ok: false,
      status: 401,
      error: "Missing or malformed Authorization Bearer token.",
    };
  }

  const token = authorizationHeader.slice("Bearer ".length).trim();
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: "Empty Bearer token.",
    };
  }

  let verifyFn = options?.tokenVerifier;
  if (!verifyFn) {
    const app = getFirebaseAdminApp();
    if (!app) {
      return {
        ok: false,
        status: 503,
        error:
          "Firebase Admin SDK is not configured on the server. Supply FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY.",
      };
    }
    const auth = getAuth(app);
    verifyFn = (idToken: string) => auth.verifyIdToken(idToken);
  }

  try {
    const decoded = await verifyFn(token);
    if (!isAuthorizedCoordinatorClaims(decoded, options?.allowedEmailsEnv)) {
      return {
        ok: false,
        status: 403,
        error:
          "Authenticated user does not hold coordinator authorization (missing coordinator claim or allowlist entry).",
      };
    }

    return {
      ok: true,
      coordinator: {
        uid: decoded.uid,
        email: decoded.email ?? "unknown@coordinator",
        role: "coordinator",
      },
    };
  } catch {
    return {
      ok: false,
      status: 401,
      error: "Invalid or expired Firebase ID token.",
    };
  }
}
