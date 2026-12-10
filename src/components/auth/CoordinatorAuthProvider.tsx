"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import {
  getFirebaseClientAuth,
  signInCoordinator,
  signOutCoordinator,
} from "@/lib/firebase/client";
import { CloseIcon, ShieldCheckIcon } from "@/components/ui/Icons";
import { StatusBadge } from "@/components/ui/StatusBadge";

export interface FirebaseStatusInfo {
  clientConfigured: boolean;
  missingClientEnvVars: string[];
  serverConfigured: boolean;
  missingServerEnvVars: string[];
}

interface CoordinatorAuthContextValue {
  user: User | null;
  idToken: string | null;
  firebaseStatus: FirebaseStatusInfo | null;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  signOut: () => Promise<void>;
}

const CoordinatorAuthContext =
  createContext<CoordinatorAuthContextValue | null>(null);

export function useCoordinatorAuth() {
  const ctx = useContext(CoordinatorAuthContext);
  if (!ctx) {
    throw new Error(
      "useCoordinatorAuth must be used inside CoordinatorAuthProvider"
    );
  }
  return ctx;
}

export function CoordinatorAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [firebaseStatus, setFirebaseStatus] =
    useState<FirebaseStatusInfo | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    fetch("/api/firebase/status")
      .then((res) => res.json())
      .then((data: FirebaseStatusInfo) => setFirebaseStatus(data))
      .catch(() => setFirebaseStatus(null));

    const auth = getFirebaseClientAuth();
    if (!auth) return;

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        const token = await nextUser.getIdToken();
        setIdToken(token);
      } else {
        setIdToken(null);
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!authModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !signingIn) {
        setAuthModalOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [authModalOpen, signingIn]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSigningIn(true);
    setAuthError(null);
    try {
      const cred = await signInCoordinator(email, password);
      const token = await cred.user.getIdToken();
      setIdToken(token);
      setPassword("");
      setAuthModalOpen(false);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : "Coordinator sign-in failed."
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOutCoordinator();
    setUser(null);
    setIdToken(null);
  };

  const isFullyConfigured =
    Boolean(firebaseStatus?.clientConfigured) &&
    Boolean(firebaseStatus?.serverConfigured);

  return (
    <CoordinatorAuthContext.Provider
      value={{
        user,
        idToken,
        firebaseStatus,
        authModalOpen,
        setAuthModalOpen,
        signOut: handleSignOut,
      }}
    >
      {children}

      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Coordinator Authentication"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-700/80 bg-[#0b1324] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheckIcon className="h-4 w-4 text-cyan-400" />
                <h2 className="text-sm font-semibold text-white">
                  Coordinator Authentication
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Close authentication modal"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            {!isFullyConfigured ? (
              <div className="mt-4 space-y-3 text-xs">
                <StatusBadge tone="amber">
                  Firebase Not Configured · Local-Only Mode
                </StatusBadge>
                <p className="leading-relaxed text-slate-300">
                  Firebase credentials are not yet configured in environment variables.
                  Protected plan approvals and Firestore persistence require valid Firebase
                  project credentials.
                </p>
                {firebaseStatus && (
                  <div className="rounded-lg border border-slate-800 bg-[#081020] p-3 font-mono text-[11px] text-slate-300">
                    {firebaseStatus.missingClientEnvVars.length > 0 && (
                      <div>
                        <span className="text-amber-300">Missing Client Vars:</span>{" "}
                        {firebaseStatus.missingClientEnvVars.join(", ")}
                      </div>
                    )}
                    {firebaseStatus.missingServerEnvVars.length > 0 && (
                      <div className="mt-1">
                        <span className="text-amber-300">Missing Server Vars:</span>{" "}
                        {firebaseStatus.missingServerEnvVars.join(", ")}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : user ? (
              <div className="mt-4 space-y-3 text-xs">
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3">
                  <div className="font-mono text-[11px] text-emerald-300">
                    Authenticated Session
                  </div>
                  <div className="mt-1 font-medium text-white">{user.email}</div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                    UID: {user.uid}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2 text-xs font-medium text-slate-200 hover:border-slate-600 hover:text-white"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <form onSubmit={handleSignIn} className="mt-4 space-y-3 text-xs">
                <div>
                  <label
                    htmlFor="coord-email"
                    className="mb-1 block font-mono text-[11px] text-slate-400"
                  >
                    Coordinator Email
                  </label>
                  <input
                    id="coord-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="coordinator@agency.org"
                    className="w-full rounded-lg border border-slate-800 bg-[#070f1e] px-3 py-2 text-xs text-white focus:border-cyan-500/50 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="coord-password"
                    className="mb-1 block font-mono text-[11px] text-slate-400"
                  >
                    Password
                  </label>
                  <input
                    id="coord-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#070f1e] px-3 py-2 text-xs text-white focus:border-cyan-500/50 focus:outline-none"
                  />
                </div>
                {authError && (
                  <div className="rounded-lg border border-red-500/35 bg-red-950/25 px-3 py-2 text-[11px] text-red-200">
                    {authError}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full rounded-lg border border-cyan-400/50 bg-cyan-500/20 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/30 disabled:opacity-50"
                >
                  {signingIn ? "Signing In..." : "Sign In as Coordinator"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </CoordinatorAuthContext.Provider>
  );
}
