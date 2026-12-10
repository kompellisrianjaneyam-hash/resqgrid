"use client";

import type { EmergencyRequest, NavSectionId } from "@/lib/types";
import { SIMULATED_WEATHER_SEVERITY } from "@/lib/data";
import type { DispatchPlannerResult } from "@/lib/planner";
import type { SwarmCoordinationResult } from "@/lib/swarm";
import type { PersistedDecisionReceipt } from "@/lib/firebase/receiptTypes";
import { buildWorkflowPipelineSummary } from "@/lib/workflow/pipeline";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface WorkflowPipelineStripProps {
  validatedIntakeRequests: EmergencyRequest[];
  activePlanResult: DispatchPlannerResult | null;
  receipts: PersistedDecisionReceipt[];
  swarmResult?: SwarmCoordinationResult | null;
  onNavigate: (section: NavSectionId) => void;
}

export function WorkflowPipelineStrip({
  validatedIntakeRequests,
  activePlanResult,
  receipts,
  swarmResult = null,
  onNavigate,
}: WorkflowPipelineStripProps) {
  const pipeline = buildWorkflowPipelineSummary({
    validatedIntakeRequests,
    activePlanResult,
    receipts,
    swarmResult,
  });

  const weather = SIMULATED_WEATHER_SEVERITY;

  return (
    <div className="space-y-3">
      {/* Simulated Weather & Flood Severity Telemetry */}
      <section
        aria-label="Simulated weather and flood severity"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-500/25 bg-[#091428] px-4 py-3 text-xs"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <StatusBadge tone="amber" dot>
            {weather.floodSeverityLevel.replace("_", " ")} (Simulated)
          </StatusBadge>
          <span className="font-medium text-white">
            River Crest +{weather.riverCrestMeters.toFixed(1)}m
          </span>
          <span className="font-mono text-slate-400">
            Rain {weather.rainfallRateMmHr} mm/hr · Wind {weather.windSpeedKts} kts ·{" "}
            {weather.closedCorridorsCount} Closed Bridge
          </span>
        </div>
        <p className="text-[11px] text-slate-300">{weather.advisorySummary}</p>
      </section>

      {/* End-to-End 9-Stage Emergency Logistics Workflow */}
      <section
        aria-label="End-to-end emergency logistics workflow"
        className="rounded-xl border border-slate-800/90 bg-[#0b1324] p-4"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-white">
              End-to-End Verified Dispatch Workflow
            </h2>
            <p className="text-xs text-slate-400">
              Click any stage to inspect or execute that step in the operational pipeline.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge tone={pipeline.hasVerifiedPlan ? "emerald" : "cyan"}>
              {pipeline.hasVerifiedPlan ? "PlanGuard Verified" : "Ready to Plan"}
            </StatusBadge>
            <StatusBadge tone={pipeline.hasApprovedDelivery ? "emerald" : "slate"}>
              {pipeline.approvedDeliveriesCount} Approved Delivery Record(s)
            </StatusBadge>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
          {pipeline.stages.map((stage) => {
            const borderClass =
              stage.status === "completed"
                ? "border-emerald-500/35 bg-emerald-500/5 hover:border-emerald-400/60"
                : stage.status === "active"
                ? "border-cyan-500/40 bg-cyan-500/10 hover:border-cyan-400/70"
                : "border-slate-800 bg-[#081020] hover:border-slate-700";

            const stepBadgeColor =
              stage.status === "completed"
                ? "bg-emerald-500/20 text-emerald-300"
                : stage.status === "active"
                ? "bg-cyan-500/20 text-cyan-200"
                : "bg-slate-800 text-slate-400";

            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => onNavigate(stage.targetSection)}
                className={`flex flex-col justify-between rounded-lg border p-2.5 text-left transition ${borderClass}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${stepBadgeColor}`}
                  >
                    {stage.stepNumber}
                  </span>
                  <span className="font-mono text-[9px] uppercase text-slate-500">
                    {stage.status}
                  </span>
                </div>
                <div className="mt-2 text-xs font-semibold text-white">
                  {stage.label}
                </div>
                <div className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-400">
                  {stage.detail}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
