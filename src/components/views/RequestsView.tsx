"use client";

import type { EmergencyRequest } from "@/lib/types";
import { AFFECTED_LOCATIONS } from "@/lib/data";
import { IntakePanel } from "@/components/dashboard/IntakePanel";
import { RequestsPanel } from "@/components/dashboard/RequestsPanel";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface RequestsViewProps {
  isLoading: boolean;
  extraRequests?: EmergencyRequest[];
  onValidatedRequest?: (request: EmergencyRequest) => void;
}

export function RequestsView({
  isLoading,
  extraRequests = [],
  onValidatedRequest,
}: RequestsViewProps) {
  return (
    <div className="space-y-5">
      <IntakePanel onValidatedRequest={onValidatedRequest} />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <RequestsPanel isLoading={isLoading} extraRequests={extraRequests} />
        </div>

        <section className="h-fit rounded-xl border border-slate-800/90 bg-[#0b1324] p-4 xl:col-span-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              Affected Basin Locations
            </h2>
            <StatusBadge tone="blue">9 Sites</StatusBadge>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Simulated flood depth & corridor access conditions
          </p>
          <div className="mt-3 space-y-2">
            {AFFECTED_LOCATIONS.map((loc) => (
              <div
                key={loc.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#081020] px-3 py-2 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold text-cyan-300">
                      {loc.code}
                    </span>
                    <span className="font-medium text-white">{loc.name}</span>
                  </div>
                  <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                    {loc.sector} · {loc.accessCondition.replaceAll("_", " ")}
                  </p>
                </div>
                <div className="text-right font-mono">
                  <div className="text-xs font-semibold text-slate-200 tabular-nums">
                    {loc.waterDepthCm} cm
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {loc.populationAffected} ppl
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
