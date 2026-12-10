"use client";

import type { PersistedDecisionReceipt } from "@/lib/firebase/receiptTypes";
import { useCoordinatorAuth } from "@/components/auth/CoordinatorAuthProvider";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  EmptyPanelState,
  LoadingPanelState,
  SimulatedNoticeBanner,
} from "@/components/ui/PanelState";

interface ReceiptsViewProps {
  isLoading: boolean;
  receipts: PersistedDecisionReceipt[];
}

export function ReceiptsView({ isLoading, receipts }: ReceiptsViewProps) {
  const { user, firebaseStatus } = useCoordinatorAuth();
  const isFirestoreActive =
    Boolean(user) &&
    Boolean(firebaseStatus?.clientConfigured) &&
    Boolean(firebaseStatus?.serverConfigured);

  return (
    <div className="space-y-5">
      <SimulatedNoticeBanner
        tone={isFirestoreActive ? "cyan" : "amber"}
        title={
          isFirestoreActive
            ? "Firestore Persisted Decision Receipts"
            : "Local-Only Session Receipts"
        }
        detail={
          isFirestoreActive
            ? "Authenticated coordinator session active. Verification and approval receipts are persisted to Firestore."
            : "Firebase is not configured or coordinator is not signed in. Receipts are stored in the current browser session only."
        }
      />

      {isLoading ? (
        <LoadingPanelState label="Loading decision receipts..." rows={5} />
      ) : receipts.length === 0 ? (
        <EmptyPanelState
          title="No verification receipts recorded"
          description="Run PlanGuard Verification, Generate Dispatch Plan, or Approve a plan to emit structured receipts."
        />
      ) : (
        <section className="overflow-hidden rounded-xl border border-slate-800/90 bg-[#0b1324]">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-white">
                PlanGuard Decision Receipts
              </h2>
              <p className="text-xs text-slate-400">
                Includes scenario version, verification checks, violations & coordinator approval
              </p>
            </div>
            <StatusBadge tone="cyan">
              {receipts.length} Receipt{receipts.length === 1 ? "" : "s"}
            </StatusBadge>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-xs">
              <thead className="border-b border-slate-800 bg-[#081020] font-mono text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Receipt / Verification ID</th>
                  <th className="px-4 py-3">Plan & Scenario</th>
                  <th className="px-4 py-3">Outcome</th>
                  <th className="px-4 py-3">Approval</th>
                  <th className="px-4 py-3">Checks</th>
                  <th className="px-4 py-3">Violations</th>
                  <th className="px-4 py-3">Storage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {receipts.map((receipt, index) => (
                  <tr
                    key={`${receipt.receiptId}-${receipt.timestamp}-${index}`}
                    className="transition hover:bg-slate-900/50"
                  >
                    <td className="px-4 py-3 font-mono">
                      <div className="font-semibold text-cyan-300">
                        {receipt.receiptId}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {receipt.verificationId}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {receipt.timestamp}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono font-medium text-white">
                        {receipt.planId}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {receipt.candidatePlanRef}
                      </div>
                      <div className="font-mono text-[10px] text-slate-500">
                        {receipt.scenarioVersion}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        tone={receipt.outcome === "PASS" ? "emerald" : "critical"}
                      >
                        {receipt.outcome}
                      </StatusBadge>
                    </td>
                    <td className="px-4 py-3">
                      {receipt.coordinatorApproval?.approved ? (
                        <div>
                          <StatusBadge tone="emerald">Approved</StatusBadge>
                          <div className="mt-1 font-mono text-[10px] text-slate-400">
                            {receipt.coordinatorApproval.approvedByEmail}
                          </div>
                        </div>
                      ) : (
                        <StatusBadge tone="slate">Unapproved</StatusBadge>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-200 tabular-nums">
                      {receipt.passedChecks.length} / {receipt.totalChecksCount}
                    </td>
                    <td className="px-4 py-3">
                      {receipt.violations.length === 0 ? (
                        <span className="font-mono text-[11px] text-emerald-400">
                          0
                        </span>
                      ) : (
                        <div className="space-y-0.5">
                          <span className="font-mono text-[11px] font-semibold text-red-300">
                            {receipt.violations.length} violation(s)
                          </span>
                          <div className="font-mono text-[10px] text-red-300/80">
                            {receipt.violations.map((v) => v.code).join(", ")}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        tone={
                          receipt.storageSource === "firestore" ? "cyan" : "amber"
                        }
                      >
                        {receipt.storageSource === "firestore"
                          ? "Firestore"
                          : "Local"}
                      </StatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
