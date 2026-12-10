"use client";

import { useState } from "react";
import {
  applyDisruptionEvent,
  createInitialSimulationSnapshot,
  generateSimulationInitialPlan,
  runStabilityAwareReplan,
} from "@/lib/simulation";
import type {
  DisruptionEventType,
  SimulationStateSnapshot,
} from "@/lib/simulation";
import type { DispatchPlannerResult } from "@/lib/planner";
import type {
  CandidateDeliveryPlan,
  VerificationResult,
} from "@/lib/verifier";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TacticalMap } from "@/components/dashboard/TacticalMap";
import { ActivityFeed } from "@/components/dashboard/ActivityFeed";
import { SimulatedNoticeBanner } from "@/components/ui/PanelState";

interface LiveOperationsViewProps {
  isLoading: boolean;
  onVerificationRecorded?: (
    plan: CandidateDeliveryPlan,
    verification: VerificationResult
  ) => void;
  onPlanUpdated?: (plannerResult: DispatchPlannerResult) => void;
}

const CHANGE_BADGE: Record<
  "preserved" | "reassigned" | "removed" | "new",
  { label: string; tone: "emerald" | "cyan" | "critical" | "blue" }
> = {
  preserved: { label: "Preserved", tone: "emerald" },
  reassigned: { label: "Reassigned", tone: "cyan" },
  removed: { label: "Removed", tone: "critical" },
  new: { label: "New Priority", tone: "blue" },
};

export function LiveOperationsView({
  isLoading,
  onVerificationRecorded,
  onPlanUpdated,
}: LiveOperationsViewProps) {
  const [snapshot, setSnapshot] = useState<SimulationStateSnapshot>(() =>
    createInitialSimulationSnapshot()
  );

  const handleGenerateInitial = () => {
    const next = generateSimulationInitialPlan(
      snapshot,
      new Date().toISOString()
    );
    setSnapshot(next);
    if (next.currentPlanResult) {
      onPlanUpdated?.(next.currentPlanResult);
      onVerificationRecorded?.(
        next.currentPlanResult.plan,
        next.currentPlanResult.verification
      );
    }
  };

  const handleTriggerDisruption = (eventType: DisruptionEventType) => {
    const next = applyDisruptionEvent(
      snapshot,
      eventType,
      new Date().toISOString()
    );
    setSnapshot(next);
  };

  const handleRunReplanning = () => {
    const next = runStabilityAwareReplan(snapshot, {
      verifiedAt: new Date().toISOString(),
    });
    setSnapshot(next);
    if (next.currentPlanResult) {
      onPlanUpdated?.(next.currentPlanResult);
      const eventNames = next.activeEvents.map((e) => e.type).join(", ");
      const annotatedPlan: CandidateDeliveryPlan = {
        ...next.currentPlanResult.plan,
        label: `${next.replanMode} (${eventNames || "No Disruptions"} · ${
          next.lastStability?.preservedPct ?? 100
        }% preserved)`,
      };
      onVerificationRecorded?.(
        annotatedPlan,
        next.currentPlanResult.verification
      );
    }
  };

  const handleReset = () => {
    setSnapshot(createInitialSimulationSnapshot());
  };

  const currentPlan = snapshot.currentPlanResult;
  const stability = snapshot.lastStability;

  return (
    <div className="space-y-5">
      <SimulatedNoticeBanner
        tone="amber"
        title="Disaster Disruption Simulation & Stability-Aware Replanning"
        detail="Trigger operational disruptions on the River Basin Flood scenario, run minimal-disruption repair with PlanGuard verification, and inspect stability metrics."
      />

      {/* Simulation Controls Bar */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0b1324] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-white">
                Disruption Simulation Controls
              </h2>
              <StatusBadge tone="cyan">
                Cycle #{snapshot.cycle} · {snapshot.replanMode}
              </StatusBadge>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              1. Generate Initial Plan → 2. Inject Disruption(s) → 3. Run Replanning (PlanGuard Verified)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleGenerateInitial}
              className="rounded-lg border border-blue-400/50 bg-blue-500/20 px-3 py-1.5 text-xs font-semibold text-blue-100 transition hover:bg-blue-500/30"
            >
              Generate Initial Plan
            </button>
            <button
              type="button"
              onClick={() =>
                handleTriggerDisruption("EAST_CAUSEWAY_BRIDGE_CLOSED")
              }
              className="rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-xs font-medium text-red-200 transition hover:bg-red-500/25"
            >
              Close Bridge
            </button>
            <button
              type="button"
              onClick={() => handleTriggerDisruption("VEHICLE_BREAKDOWN")}
              className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200 transition hover:bg-amber-500/25"
            >
              Break Down Vehicle
            </button>
            <button
              type="button"
              onClick={() =>
                handleTriggerDisruption("NEW_CRITICAL_MEDICAL_REQUEST")
              }
              className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/25"
            >
              Add Critical Medical Request
            </button>
            <button
              type="button"
              onClick={handleRunReplanning}
              disabled={!snapshot.initialPlanResult}
              className="rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Run Replanning
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
            >
              Reset Scenario
            </button>
          </div>
        </div>

        {/* Active Disruptions Strip */}
        {snapshot.activeEvents.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-800 pt-3">
            {snapshot.activeEvents.map((evt) => (
              <div
                key={evt.id}
                className="rounded-lg border border-red-500/30 bg-red-950/20 px-3 py-1.5 text-xs"
              >
                <span className="font-mono font-semibold text-red-300">
                  {evt.label}
                </span>{" "}
                <span className="text-slate-300">— {evt.detail}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Stability Metrics & PlanGuard Outcome */}
      {currentPlan && (
        <section className="rounded-xl border border-slate-800/90 bg-[#0b1324] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-white">
                  Active Plan: {currentPlan.plan.planId}
                </h3>
                <StatusBadge
                  tone={currentPlan.verification.accepted ? "emerald" : "critical"}
                  dot
                >
                  {currentPlan.verification.accepted
                    ? "PlanGuard PASS"
                    : "PlanGuard REJECTED"}
                </StatusBadge>
                {snapshot.usedFallbackPlanner && (
                  <StatusBadge tone="amber">Full Replan Fallback</StatusBadge>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                {currentPlan.verification.summary} · Planning duration{" "}
                {currentPlan.planningDurationMs} ms
              </p>
            </div>
            <div className="font-mono text-xs text-slate-400">
              {currentPlan.totalPlannedDeliveries} active deliveries ·{" "}
              {currentPlan.unmetDemand.length} unmet
            </div>
          </div>

          {stability && (
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-lg border border-slate-800 bg-[#081020] p-2.5">
                <div className="font-mono text-[10px] uppercase text-slate-400">
                  Previous
                </div>
                <div className="mt-1 font-mono text-lg font-semibold text-white tabular-nums">
                  {stability.previousAssignmentCount}
                </div>
              </div>
              <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-2.5">
                <div className="font-mono text-[10px] uppercase text-emerald-300/80">
                  Preserved
                </div>
                <div className="mt-1 font-mono text-lg font-semibold text-emerald-300 tabular-nums">
                  {stability.preservedAssignments}
                </div>
              </div>
              <div className="rounded-lg border border-cyan-500/25 bg-cyan-500/5 p-2.5">
                <div className="font-mono text-[10px] uppercase text-cyan-300/80">
                  Reassigned
                </div>
                <div className="mt-1 font-mono text-lg font-semibold text-cyan-300 tabular-nums">
                  {stability.changedAssignments}
                </div>
              </div>
              <div className="rounded-lg border border-red-500/25 bg-red-500/5 p-2.5">
                <div className="font-mono text-[10px] uppercase text-red-300/80">
                  Removed
                </div>
                <div className="mt-1 font-mono text-lg font-semibold text-red-300 tabular-nums">
                  {stability.removedAssignments}
                </div>
              </div>
              <div className="rounded-lg border border-blue-500/25 bg-blue-500/5 p-2.5">
                <div className="font-mono text-[10px] uppercase text-blue-300/80">
                  New Priority
                </div>
                <div className="mt-1 font-mono text-lg font-semibold text-blue-300 tabular-nums">
                  {stability.newlyAssignedDeliveries}
                </div>
              </div>
              <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-2.5">
                <div className="font-mono text-[10px] uppercase text-emerald-200">
                  Plan Stability
                </div>
                <div className="mt-1 font-mono text-lg font-semibold text-emerald-200 tabular-nums">
                  {stability.preservedPct}%
                </div>
              </div>
            </div>
          )}

          {/* Initial vs Revised Assignment Comparison */}
          {snapshot.comparisons.length > 0 && (
            <div className="mt-4 space-y-2">
              <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Initial vs. Revised Assignment Comparison
              </div>
              <div className="space-y-2">
                {snapshot.comparisons.map((cmp) => {
                  const badge = CHANGE_BADGE[cmp.changeKind];
                  return (
                    <div
                      key={`${cmp.requestId}-${cmp.changeKind}`}
                      className="rounded-lg border border-slate-800/80 bg-[#081020] p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-cyan-300">
                            {cmp.requestId}
                          </span>
                          <span className="font-medium text-white">
                            {cmp.locationName}
                          </span>
                        </div>
                        <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
                      </div>
                      <p className="mt-1 text-slate-300">{cmp.reason}</p>
                      <div className="mt-1.5 grid grid-cols-1 gap-1 font-mono text-[11px] text-slate-400 md:grid-cols-2">
                        {cmp.previousSummary && (
                          <div>Initial: {cmp.previousSummary}</div>
                        )}
                        {cmp.revisedSummary && (
                          <div className="text-cyan-200/90">
                            Revised: {cmp.revisedSummary}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Existing Tactical Map & Simulated Route Overlays */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <TacticalMap isLoading={isLoading} tall />
        </div>

        <div className="space-y-5 xl:col-span-4">
          <section className="rounded-xl border border-slate-800/90 bg-[#0b1324] p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">
                Simulation Route Network
              </h2>
              <StatusBadge tone="cyan">
                {snapshot.scenarioState.routeSegments.length} Segments
              </StatusBadge>
            </div>
            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
              {snapshot.scenarioState.routeSegments.map((seg) => (
                <div
                  key={seg.id}
                  className="rounded-lg border border-slate-800/80 bg-[#081020] p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-white">{seg.name}</span>
                    <StatusBadge tone={seg.isClosed ? "critical" : "emerald"}>
                      {seg.isClosed ? "Closed" : "Open"}
                    </StatusBadge>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-slate-400">
                    {seg.fromNodeId.toUpperCase()} → {seg.toNodeId.toUpperCase()} ·{" "}
                    {seg.distanceKm} km · {seg.estimatedMinutes}m
                  </p>
                </div>
              ))}
            </div>
          </section>

          <ActivityFeed isLoading={isLoading} />
        </div>
      </div>
    </div>
  );
}
