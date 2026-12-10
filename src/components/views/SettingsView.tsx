"use client";

import { PLANGUARD_MODULE_STATUS } from "@/lib/verifier";
import { PLANNER_MODULE_STATUS } from "@/lib/planner";
import { INTAKE_MODULE_STATUS } from "@/lib/intake";
import { SIMULATION_MODULE_STATUS } from "@/lib/simulation";
import { useCoordinatorAuth } from "@/components/auth/CoordinatorAuthProvider";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SimulatedNoticeBanner } from "@/components/ui/PanelState";

interface SettingsViewProps {
  isSimulatingLoad: boolean;
  onToggleSimulatingLoad: () => void;
}

export function SettingsView({
  isSimulatingLoad,
  onToggleSimulatingLoad,
}: SettingsViewProps) {
  const { firebaseStatus, user, setAuthModalOpen } = useCoordinatorAuth();
  const modules = [
    { name: "src/lib/planner", role: "Dispatch Proposal Engine", status: PLANNER_MODULE_STATUS },
    { name: "src/lib/verifier", role: "PlanGuard Constraint Verifier", status: PLANGUARD_MODULE_STATUS },
    { name: "src/lib/intake", role: "Emergency Intake Normalizer", status: INTAKE_MODULE_STATUS },
    { name: "src/lib/simulation", role: "River Basin Flood Clock & Telemetry", status: SIMULATION_MODULE_STATUS },
  ];

  return (
    <div className="space-y-5">
      <SimulatedNoticeBanner
        title="Command Centre Configuration"
        detail="Operational state runs in Local-Only mode unless Firebase client & server environment variables are configured."
      />

      <section className="rounded-xl border border-slate-800/90 bg-[#0b1324] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Firebase & Coordinator Authentication Status
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Spark-compatible Auth + Firestore persistence setup
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25"
          >
            {user ? `Signed in: ${user.email}` : "Open Auth / Setup"}
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-slate-800 bg-[#081020] p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-white">Firebase Client SDK</span>
              <StatusBadge
                tone={firebaseStatus?.clientConfigured ? "emerald" : "amber"}
              >
                {firebaseStatus?.clientConfigured ? "Configured" : "Not Configured"}
              </StatusBadge>
            </div>
            {firebaseStatus && firebaseStatus.missingClientEnvVars.length > 0 && (
              <p className="mt-2 font-mono text-[11px] text-amber-300">
                Missing: {firebaseStatus.missingClientEnvVars.join(", ")}
              </p>
            )}
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#081020] p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-white">Firebase Admin SDK</span>
              <StatusBadge
                tone={firebaseStatus?.serverConfigured ? "emerald" : "amber"}
              >
                {firebaseStatus?.serverConfigured ? "Configured" : "Not Configured"}
              </StatusBadge>
            </div>
            {firebaseStatus && firebaseStatus.missingServerEnvVars.length > 0 && (
              <p className="mt-2 font-mono text-[11px] text-amber-300">
                Missing: {firebaseStatus.missingServerEnvVars.join(", ")}
              </p>
            )}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-800/90 bg-[#0b1324] p-4">
          <h2 className="text-sm font-semibold text-white">
            CalmOps Interface Controls
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Local visual inspection toggles for Milestone 1 verification
          </p>

          <div className="mt-4 flex items-center justify-between rounded-lg border border-slate-800 bg-[#081020] p-3">
            <div>
              <div className="text-xs font-medium text-white">
                Preview Panel Loading Skeletons
              </div>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Switches dashboard panels to deterministic loading states for UI verification.
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleSimulatingLoad}
              className={`rounded-md border px-3 py-1.5 font-mono text-xs transition ${
                isSimulatingLoad
                  ? "border-cyan-400/50 bg-cyan-500/20 text-cyan-200"
                  : "border-slate-700 bg-slate-900 text-slate-300 hover:text-white"
              }`}
            >
              {isSimulatingLoad ? "Active" : "Enable"}
            </button>
          </div>
        </section>

        <section className="rounded-xl border border-slate-800/90 bg-[#0b1324] p-4">
          <h2 className="text-sm font-semibold text-white">
            Module Foundation Status
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Clean TypeScript boundaries prepared for upcoming hackathon milestones
          </p>

          <div className="mt-4 space-y-2.5">
            {modules.map((mod) => (
              <div
                key={mod.name}
                className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-[#081020] px-3 py-2.5 text-xs"
              >
                <div>
                  <div className="font-mono text-cyan-300">{mod.name}</div>
                  <div className="text-[11px] text-slate-400">{mod.role}</div>
                </div>
                <StatusBadge tone="slate">{mod.status}</StatusBadge>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
