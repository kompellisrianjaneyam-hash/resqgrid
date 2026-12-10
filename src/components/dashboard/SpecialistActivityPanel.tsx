"use client";

import type { SwarmCoordinationResult } from "@/lib/swarm";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface SpecialistActivityPanelProps {
  swarmResult: SwarmCoordinationResult;
}

export function SpecialistActivityPanel({
  swarmResult,
}: SpecialistActivityPanelProps) {
  return (
    <section
      aria-label="Specialist coordination evidence"
      className="rounded-xl border border-cyan-500/30 bg-[#0b1324] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-white">
              Logistics Swarm Coordination Evidence
            </h3>
            <StatusBadge tone="cyan">
              {swarmResult.totalCoordinationMs} ms
            </StatusBadge>
          </div>
          <p className="mt-0.5 text-xs text-slate-300">
            {swarmResult.explanation}
          </p>
        </div>
        <span className="font-mono text-[11px] text-slate-400">
          Coordinated: {swarmResult.coordinatedAt}
        </span>
      </div>

      <div className="mt-3 space-y-2.5">
        {swarmResult.specialistTraces.map((trace) => {
          const tone =
            trace.status === "ACCEPTED"
              ? "emerald"
              : trace.status === "PARTIAL"
              ? "amber"
              : "critical";

          return (
            <div
              key={trace.specialistId}
              className="rounded-lg border border-slate-800/80 bg-[#081020] p-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-white">
                  {trace.specialistName}
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-slate-500">
                    {trace.durationMs} ms
                  </span>
                  <StatusBadge tone={tone}>{trace.status}</StatusBadge>
                </div>
              </div>

              <div className="mt-2 grid grid-cols-1 gap-1.5 text-[11px] md:grid-cols-3">
                <div>
                  <span className="font-mono text-[10px] uppercase text-slate-500">
                    Input Processed
                  </span>
                  <p className="mt-0.5 text-slate-300">{trace.inputProcessed}</p>
                </div>
                <div>
                  <span className="font-mono text-[10px] uppercase text-slate-500">
                    Decision / Recommendation
                  </span>
                  <p className="mt-0.5 text-slate-200">
                    {trace.decisionOrRecommendation}
                  </p>
                </div>
                <div>
                  <span className="font-mono text-[10px] uppercase text-slate-500">
                    Output to Orchestrator
                  </span>
                  <p className="mt-0.5 font-mono text-cyan-200/90">
                    {trace.outputPassedToOrchestrator}
                  </p>
                </div>
              </div>

              {trace.rejectedItems.length > 0 && (
                <div className="mt-2 rounded border border-red-500/25 bg-red-950/20 px-2.5 py-2">
                  <div className="font-mono text-[10px] font-semibold uppercase text-red-300">
                    Rejected / Flagged Items ({trace.rejectedItems.length})
                  </div>
                  <ul className="mt-1 space-y-0.5 text-[11px] text-slate-300">
                    {trace.rejectedItems.map((item, idx) => (
                      <li key={`${item.entity}-${idx}`}>
                        <span className="font-mono text-red-200">
                          {item.entity}:
                        </span>{" "}
                        {item.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
