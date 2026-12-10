"use client";

import { useState } from "react";
import {
  DEMO_PLAN_FIXTURES,
  INVALID_PLAN_FIXTURES,
  VALID_FEASIBLE_PLAN,
  verifyCandidatePlan,
} from "@/lib/verifier";
import type { VerificationResult } from "@/lib/verifier";
import { ShieldCheckIcon } from "@/components/ui/Icons";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { LoadingPanelState, SimulatedNoticeBanner } from "@/components/ui/PanelState";

interface PlanGuardPanelProps {
  isLoading?: boolean;
  onInspectDetails?: () => void;
}

const INITIAL_VALID_RESULT: VerificationResult = verifyCandidatePlan(
  VALID_FEASIBLE_PLAN,
  { verifiedAt: "2026-12-10T12:22:00Z" }
);

const INITIAL_REJECTION_RESULT: VerificationResult = verifyCandidatePlan(
  INVALID_PLAN_FIXTURES.closed_bridge.plan,
  { verifiedAt: "2026-12-10T12:22:00Z" }
);

export function PlanGuardPanel({
  isLoading = false,
  onInspectDetails,
}: PlanGuardPanelProps) {
  const [latestResult, setLatestResult] =
    useState<VerificationResult>(INITIAL_VALID_RESULT);
  const [toggleInvalidNext, setToggleInvalidNext] = useState(true);

  const handleRunQuickVerification = () => {
    const fixture = toggleInvalidNext
      ? INVALID_PLAN_FIXTURES.closed_bridge.plan
      : VALID_FEASIBLE_PLAN;
    const result = verifyCandidatePlan(fixture, {
      verifiedAt: new Date().toISOString(),
    });
    setLatestResult(result);
    setToggleInvalidNext((prev) => !prev);
  };

  const invalidCount = DEMO_PLAN_FIXTURES.filter((f) => !f.expectedAccepted).length;

  return (
    <section
      aria-label="PlanGuard verification status"
      className="flex flex-col rounded-xl border border-slate-800/90 bg-[#0b1324] p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-500/10 text-emerald-300">
            <ShieldCheckIcon className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-white">
                PlanGuard Status
              </h2>
              <StatusBadge tone="emerald" dot>
                Deterministic
              </StatusBadge>
            </div>
            <p className="text-xs text-slate-400">
              Verifier-Enforced Dispatch · ID {latestResult.verificationId}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleRunQuickVerification}
            className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/25"
          >
            {toggleInvalidNext ? "Test Closed-Bridge Plan" : "Test Valid Plan"}
          </button>
          {onInspectDetails && (
            <button
              type="button"
              onClick={onInspectDetails}
              className="rounded-md border border-slate-700/80 bg-slate-900/70 px-2.5 py-1 text-xs font-medium text-cyan-300 transition hover:border-cyan-500/40 hover:bg-cyan-500/10"
            >
              Full Verifier
            </button>
          )}
        </div>
      </div>

      <div className="mt-3">
        <SimulatedNoticeBanner
          title="Authoritative Verifier Active"
          detail="PlanGuard independently recalculates weights, stock conservation, route connectivity, and closures against River Basin Flood fixtures."
        />
      </div>

      {isLoading ? (
        <div className="mt-3">
          <LoadingPanelState label="Evaluating PlanGuard invariant checks..." rows={3} />
        </div>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-300/80">
                Rules Enforced
              </div>
              <div className="mt-1 font-mono text-2xl font-semibold text-emerald-300 tabular-nums">
                {latestResult.checks.length}
              </div>
            </div>
            <div className="rounded-lg border border-red-500/25 bg-red-500/5 p-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-red-300/80">
                Invalid Fixtures Caught
              </div>
              <div className="mt-1 font-mono text-2xl font-semibold text-red-300 tabular-nums">
                {invalidCount}
              </div>
            </div>
          </div>

          <div className="mt-3 rounded-lg border border-slate-800 bg-[#081020] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold text-white">
                  {latestResult.planId}
                </span>
                <StatusBadge
                  tone={latestResult.accepted ? "emerald" : "critical"}
                >
                  {latestResult.accepted ? "PASS" : "REJECTED"}
                </StatusBadge>
              </div>
              <span className="font-mono text-[11px] text-slate-500">
                {latestResult.verifiedAt}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-300">{latestResult.summary}</p>

            <ul className="mt-2.5 space-y-1.5">
              {latestResult.checks.slice(0, 3).map((chk) => (
                <li
                  key={chk.id}
                  className="flex items-start justify-between gap-2 rounded border border-slate-800/80 bg-slate-900/50 px-2.5 py-1.5 text-[11px]"
                >
                  <div>
                    <span className="font-medium text-slate-200">
                      {chk.ruleName}
                    </span>
                    <p className="text-slate-400">{chk.detail}</p>
                  </div>
                  <span
                    className={`font-mono text-[10px] font-semibold uppercase ${
                      chk.status === "passed" ? "text-emerald-400" : "text-red-400"
                    }`}
                  >
                    {chk.status === "passed" ? "PASS" : "FAIL"}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {(latestResult.violations[0] ?? INITIAL_REJECTION_RESULT.violations[0]) && (
            <div className="mt-2.5 rounded-lg border border-red-500/25 bg-red-950/20 px-3 py-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold text-red-300">
                  {latestResult.violations[0]
                    ? `Violation · ${latestResult.violations[0].code}`
                    : `Sample Caught · ${INITIAL_REJECTION_RESULT.violations[0].code}`}
                </span>
                <span className="font-mono text-[10px] text-red-300/80">
                  {
                    (
                      latestResult.violations[0] ??
                      INITIAL_REJECTION_RESULT.violations[0]
                    ).affectedEntity
                  }
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-300">
                {
                  (
                    latestResult.violations[0] ??
                    INITIAL_REJECTION_RESULT.violations[0]
                  ).message
                }
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
