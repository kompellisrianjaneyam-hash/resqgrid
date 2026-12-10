"use client";

import { useState } from "react";
import type { EmergencyRequest } from "@/lib/types";
import type { PersistedDecisionReceipt } from "@/lib/firebase/receiptTypes";
import { useCoordinatorAuth } from "@/components/auth/CoordinatorAuthProvider";
import { SpecialistActivityPanel } from "@/components/dashboard/SpecialistActivityPanel";
import type { DispatchPlannerResult } from "@/lib/planner";
import { runReliefCoordinationSwarm } from "@/lib/swarm";
import type { SwarmCoordinationResult } from "@/lib/swarm";
import {
  DEMO_PLAN_FIXTURES,
  VALID_FEASIBLE_PLAN,
  buildAuthoritativeScenarioState,
  verifyCandidatePlan,
} from "@/lib/verifier";
import type {
  CandidateDeliveryPlan,
  PlanScenarioFixture,
  VerificationResult,
} from "@/lib/verifier";
import { ShieldCheckIcon } from "@/components/ui/Icons";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { LoadingPanelState, SimulatedNoticeBanner } from "@/components/ui/PanelState";

interface PlanGuardViewProps {
  isLoading: boolean;
  extraRequests?: EmergencyRequest[];
  onVerificationRecorded?: (
    plan: CandidateDeliveryPlan,
    verification: VerificationResult
  ) => void;
  onPlanApprovedReceipt?: (receipt: PersistedDecisionReceipt) => void;
  onPlanGenerated?: (plannerResult: DispatchPlannerResult) => void;
  onSwarmCoordinated?: (swarmResult: SwarmCoordinationResult) => void;
}

const INITIAL_RESULT = verifyCandidatePlan(VALID_FEASIBLE_PLAN, {
  verifiedAt: "2026-12-10T12:22:00Z",
});

export function PlanGuardView({
  isLoading,
  extraRequests = [],
  onVerificationRecorded,
  onPlanApprovedReceipt,
  onPlanGenerated,
  onSwarmCoordinated,
}: PlanGuardViewProps) {
  const { user, idToken, firebaseStatus, setAuthModalOpen } =
    useCoordinatorAuth();
  const [approving, setApproving] = useState(false);
  const [approvalNotice, setApprovalNotice] = useState<{
    tone: "emerald" | "critical";
    message: string;
  } | null>(null);
  const [selectedKey, setSelectedKey] = useState<string>(
    DEMO_PLAN_FIXTURES[0].key
  );
  const [result, setResult] = useState<VerificationResult>(INITIAL_RESULT);
  const [plannerResult, setPlannerResult] =
    useState<DispatchPlannerResult | null>(null);
  const [swarmResult, setSwarmResult] =
    useState<SwarmCoordinationResult | null>(null);
  const [batchResults, setBatchResults] = useState<
    Array<{ fixture: PlanScenarioFixture; result: VerificationResult }>
  >([]);

  const selectedFixture =
    DEMO_PLAN_FIXTURES.find((f) => f.key === selectedKey) ??
    DEMO_PLAN_FIXTURES[0];

  const handleGenerateDispatchPlan = () => {
    const baseState = buildAuthoritativeScenarioState();
    const scenarioState =
      extraRequests.length > 0
        ? {
            ...baseState,
            requests: [...extraRequests, ...baseState.requests],
          }
        : baseState;

    const swarm = runReliefCoordinationSwarm({
      scenarioState,
      verifiedAt: new Date().toISOString(),
    });
    const generated = swarm.plannerResult;
    setSwarmResult(swarm);
    setPlannerResult(generated);
    setResult(generated.verification);
    onSwarmCoordinated?.(swarm);
    onPlanGenerated?.(generated);
    onVerificationRecorded?.(generated.plan, generated.verification);
  };

  const handleRunVerification = () => {
    const nextResult = verifyCandidatePlan(selectedFixture.plan, {
      verifiedAt: new Date().toISOString(),
    });
    setResult(nextResult);
    onVerificationRecorded?.(selectedFixture.plan, nextResult);
  };

  const handleRunAllFixtures = () => {
    const now = new Date().toISOString();
    const evaluated = DEMO_PLAN_FIXTURES.map((fixture) => {
      const next = verifyCandidatePlan(fixture.plan, { verifiedAt: now });
      onVerificationRecorded?.(fixture.plan, next);
      return { fixture, result: next };
    });
    setBatchResults(evaluated);
    const matching = evaluated.find((e) => e.fixture.key === selectedKey);
    if (matching) {
      setResult(matching.result);
    }
  };

  const activeCandidatePlan =
    plannerResult && result.planId === plannerResult.plan.planId
      ? plannerResult.plan
      : selectedFixture.plan;

  const handleApprovePlan = async () => {
    if (
      !user ||
      !idToken ||
      !firebaseStatus?.clientConfigured ||
      !firebaseStatus?.serverConfigured
    ) {
      setAuthModalOpen(true);
      return;
    }

    setApproving(true);
    setApprovalNotice(null);
    try {
      const res = await fetch("/api/plans/approve", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ plan: activeCandidatePlan }),
      });

      const data: {
        error?: string;
        persisted?: boolean;
        receipt?: PersistedDecisionReceipt;
      } = await res.json();

      if (!res.ok) {
        setApprovalNotice({
          tone: "critical",
          message: data.error ?? "Server rejected plan approval.",
        });
        return;
      }

      if (data.receipt) {
        onPlanApprovedReceipt?.(data.receipt);
      }
      setApprovalNotice({
        tone: "emerald",
        message: data.persisted
          ? `Plan ${activeCandidatePlan.planId} server-verified and approved in Firestore by ${user.email}.`
          : `Plan ${activeCandidatePlan.planId} server-verified and approved locally.`,
      });
    } catch {
      setApprovalNotice({
        tone: "critical",
        message: "Failed to contact /api/plans/approve.",
      });
    } finally {
      setApproving(false);
    }
  };

  const passedChecksCount = result.checks.filter(
    (c) => c.status === "passed"
  ).length;

  return (
    <div className="space-y-5">
      <SimulatedNoticeBanner
        title="PlanGuard Verifier-Enforced Dispatch"
        detail="Generate a deterministic dispatch plan or test candidate fixtures. Every generated plan is automatically submitted to verifyCandidatePlan and recorded as an in-session decision receipt."
      />

      {/* Controls: Generate Dispatch Plan + Fixture Verification Runner */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0b1324] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-500/35 bg-cyan-500/10 text-cyan-300">
              <ShieldCheckIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                Deterministic Planner & Verification Runner
              </h2>
              <p className="text-xs text-slate-400">
                Priority-aware allocation + Dijkstra open-route solver + mandatory PlanGuard verification.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleGenerateDispatchPlan}
              className="rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-3.5 py-2 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-500/30"
            >
              Run Swarm & Generate Plan
            </button>
            <button
              type="button"
              onClick={handleRunVerification}
              className="rounded-lg border border-cyan-400/50 bg-cyan-500/20 px-3.5 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/30"
            >
              Run PlanGuard Verification
            </button>
            <button
              type="button"
              onClick={handleRunAllFixtures}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:text-white"
            >
              Verify All {DEMO_PLAN_FIXTURES.length} Fixtures
            </button>
          </div>
        </div>

        {/* Fixture Selector */}
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {DEMO_PLAN_FIXTURES.map((fixture) => {
            const isSelected = fixture.key === selectedKey;
            return (
              <button
                key={fixture.key}
                type="button"
                onClick={() => {
                  setSelectedKey(fixture.key);
                  const next = verifyCandidatePlan(fixture.plan, {
                    verifiedAt: new Date().toISOString(),
                  });
                  setResult(next);
                  onVerificationRecorded?.(fixture.plan, next);
                }}
                className={`rounded-lg border p-3 text-left transition ${
                  isSelected
                    ? "border-cyan-400/60 bg-cyan-500/10"
                    : "border-slate-800 bg-[#081020] hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">
                    {fixture.title}
                  </span>
                  <StatusBadge
                    tone={fixture.expectedAccepted ? "emerald" : "critical"}
                  >
                    {fixture.expectedAccepted ? "Valid" : "Invalid"}
                  </StatusBadge>
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] text-slate-400">
                  {fixture.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Specialist Coordination Evidence */}
      {swarmResult && <SpecialistActivityPanel swarmResult={swarmResult} />}

      {/* Generated Dispatch Plan Output */}
      {plannerResult && (
        <section
          aria-label="Generated dispatch plan output"
          className="rounded-xl border border-emerald-500/30 bg-[#0b1324] p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-white">
                  Generated Dispatch Plan · {plannerResult.plan.planId}
                </h3>
                <StatusBadge
                  tone={plannerResult.verification.accepted ? "emerald" : "critical"}
                  dot
                >
                  {plannerResult.verification.accepted
                    ? "PlanGuard PASS"
                    : "PlanGuard REJECTED"}
                </StatusBadge>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                {plannerResult.totalPlannedDeliveries} planned deliveries · Planning duration{" "}
                <span className="font-mono text-cyan-300">
                  {plannerResult.planningDurationMs} ms
                </span>{" "}
                · Critical demand coverage{" "}
                <span className="font-mono text-emerald-300">
                  {plannerResult.criticalDemandCoverage.coveragePct}%
                </span>{" "}
                ({plannerResult.criticalDemandCoverage.fullyCoveredCritical}/
                {plannerResult.criticalDemandCoverage.totalCriticalRequests} full,{" "}
                {plannerResult.criticalDemandCoverage.partiallyCoveredCritical} partial,{" "}
                {plannerResult.criticalDemandCoverage.uncoveredCritical} unmet)
              </p>
            </div>

            <div className="font-mono text-[11px] text-slate-400">
              Verifier ID: {plannerResult.verification.verificationId}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Delivery Assignments & Routes */}
            <div className="space-y-2.5">
              <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Delivery Assignments & Dijkstra Routes ({plannerResult.assignedVehicles.length})
              </div>
              {plannerResult.assignedVehicles.map((assign) => {
                const route = plannerResult.deliveryRoutes.find(
                  (r) => r.legId === assign.legId
                );
                return (
                  <div
                    key={assign.legId}
                    className="rounded-lg border border-slate-800/80 bg-[#081020] p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-cyan-300">
                          {assign.legId}
                        </span>
                        <span className="font-medium text-white">
                          {assign.callsign} → {assign.destinationName}
                        </span>
                      </div>
                      <StatusBadge tone="blue">{assign.requestId}</StatusBadge>
                    </div>
                    <div className="mt-1.5 font-mono text-[11px] text-slate-400">
                      Payload: {assign.payloadKg.toLocaleString("en-US")} /{" "}
                      {assign.maxCapacityKg.toLocaleString("en-US")} kg · Depart t+
                      {assign.departureOffsetMinutes}m · Transit ~{assign.estimatedMinutes}m
                    </div>
                    {route && (
                      <div className="mt-1 font-mono text-[11px] text-cyan-200/85">
                        Route: {route.warehouseCode} → {route.segmentNames.join(" → ")} (
                        {route.totalDistanceKm} km)
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Warehouse Allocations & Unmet Demand */}
            <div className="space-y-4">
              <div>
                <div className="mb-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Warehouse Allocations ({plannerResult.warehouseAllocations.length})
                </div>
                <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                  {plannerResult.warehouseAllocations.map((alloc, idx) => (
                    <div
                      key={`${alloc.warehouseId}-${alloc.category}-${idx}`}
                      className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-[#081020] px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-mono text-cyan-300">
                          {alloc.warehouseCode}
                        </span>{" "}
                        <span className="text-slate-200">{alloc.label}</span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-300 tabular-nums">
                        -{alloc.allocatedQuantity} {alloc.unit}{" "}
                        <span className="text-slate-500">
                          ({alloc.remainingQuantity} left)
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-300/90">
                  Unmet Demand ({plannerResult.unmetDemand.length})
                </div>
                {plannerResult.unmetDemand.length === 0 ? (
                  <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3 text-xs text-emerald-200">
                    All emergency requests fully covered.
                  </div>
                ) : (
                  <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                    {plannerResult.unmetDemand.map((unmet) => (
                      <div
                        key={unmet.requestId}
                        className="rounded-lg border border-amber-500/25 bg-amber-950/15 p-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-amber-200">
                            {unmet.requestId} · {unmet.locationName}
                          </span>
                          <StatusBadge
                            tone={
                              unmet.urgency === "critical"
                                ? "critical"
                                : unmet.urgency === "high"
                                ? "amber"
                                : "blue"
                            }
                          >
                            {unmet.urgency}
                          </StatusBadge>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-300">
                          {unmet.reason}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {isLoading ? (
        <LoadingPanelState
          label="Executing deterministic constraint checks..."
          rows={5}
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Left: Verification Verdict & Violations */}
          <div className="space-y-5 xl:col-span-5">
            <section className="rounded-xl border border-slate-800/90 bg-[#0b1324] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <div className="font-mono text-xs text-slate-400">
                    {result.verificationId} · {result.planId}
                  </div>
                  <h3 className="mt-0.5 text-sm font-semibold text-white">
                    {plannerResult && result.planId === plannerResult.plan.planId
                      ? plannerResult.plan.label
                      : selectedFixture.title}
                  </h3>
                </div>
                <StatusBadge
                  tone={result.accepted ? "emerald" : "critical"}
                  dot
                >
                  {result.accepted ? "PASS" : "REJECTED"}
                </StatusBadge>
              </div>

              <div className="mt-3 space-y-2 text-xs">
                <p className="text-slate-200">{result.summary}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-800 bg-[#081020] px-3 py-2 font-mono text-[11px] text-slate-400">
                  <span>Verified At: {result.verifiedAt}</span>
                  <span>
                    {passedChecksCount} / {result.checks.length} Passed
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleApprovePlan}
                    disabled={!result.accepted || approving}
                    className="rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {approving
                      ? "Verifying & Approving..."
                      : user
                      ? "Approve Verified Plan"
                      : "Sign In to Approve Plan"}
                  </button>
                  <span className="font-mono text-[10px] text-slate-500">
                    Server re-verifies before approval
                  </span>
                </div>
                {approvalNotice && (
                  <div
                    className={`rounded-lg border px-3 py-2 text-xs ${
                      approvalNotice.tone === "emerald"
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                        : "border-red-500/30 bg-red-950/20 text-red-200"
                    }`}
                  >
                    {approvalNotice.message}
                  </div>
                )}
              </div>

              {/* Violations List */}
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Constraint Violations ({result.violations.length})
                  </span>
                </div>

                {result.violations.length === 0 ? (
                  <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3 text-xs text-emerald-200">
                    Zero violations detected. All hard constraints satisfied by independent recalculation.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {result.violations.map((v, idx) => (
                      <div
                        key={`${v.code}-${v.affectedEntity}-${idx}`}
                        className="rounded-lg border border-red-500/30 bg-red-950/20 p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-red-300">
                            {v.code}
                          </span>
                          <StatusBadge tone="critical">{v.severity}</StatusBadge>
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-slate-400">
                          Entity: {v.affectedEntity}
                        </div>
                        <p className="mt-1 text-slate-200">{v.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {result.warnings.length > 0 && (
                <div className="mt-4 space-y-2">
                  <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-300/80">
                    Operational Warnings ({result.warnings.length})
                  </div>
                  {result.warnings.map((w, idx) => (
                    <div
                      key={`${w.code}-${idx}`}
                      className="rounded-lg border border-amber-500/25 bg-amber-500/10 p-2.5 text-xs text-amber-100"
                    >
                      <span className="font-mono text-[11px] font-semibold text-amber-300">
                        {w.code}
                      </span>{" "}
                      ({w.affectedEntity}): {w.message}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right: Individual Constraint Checks + Batch Matrix */}
          <div className="space-y-5 xl:col-span-7">
            <section className="rounded-xl border border-slate-800/90 bg-[#0b1324] p-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Individual Constraint Checks ({result.checks.length})
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Independently evaluated against authoritative River Basin Flood state
                  </p>
                </div>
                <StatusBadge tone={result.accepted ? "emerald" : "critical"}>
                  {passedChecksCount}/{result.checks.length} Passed
                </StatusBadge>
              </div>

              <div className="mt-3 space-y-2">
                {result.checks.map((check) => (
                  <div
                    key={check.id}
                    className="flex items-start justify-between gap-3 rounded-lg border border-slate-800/80 bg-[#081020] p-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] text-slate-500">
                          {check.ruleCode}
                        </span>
                        <span className="font-medium text-white">
                          {check.ruleName}
                        </span>
                      </div>
                      <p className="mt-0.5 text-slate-400">{check.detail}</p>
                    </div>
                    <StatusBadge
                      tone={check.status === "passed" ? "emerald" : "critical"}
                    >
                      {check.status === "passed" ? "Pass" : "Fail"}
                    </StatusBadge>
                  </div>
                ))}
              </div>
            </section>

            {batchResults.length > 0 && (
              <section className="rounded-xl border border-slate-800/90 bg-[#0b1324] p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">
                    Batch Verification Suite Results
                  </h3>
                  <StatusBadge tone="cyan">
                    {batchResults.length} Evaluated
                  </StatusBadge>
                </div>
                <div className="mt-3 space-y-2">
                  {batchResults.map(({ fixture, result: itemResult }) => (
                    <div
                      key={fixture.key}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#081020] px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-medium text-white">
                          {fixture.title}
                        </span>
                        <span className="ml-2 font-mono text-[11px] text-slate-400">
                          {itemResult.planId}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-slate-400">
                          {itemResult.violations.length} violation(s)
                        </span>
                        <StatusBadge
                          tone={itemResult.accepted ? "emerald" : "critical"}
                        >
                          {itemResult.accepted ? "PASS" : "REJECTED"}
                        </StatusBadge>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
