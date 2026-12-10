"use client";

import type { DispatchPlannerResult } from "@/lib/planner";
import { FleetPanel } from "@/components/dashboard/FleetPanel";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SimulatedNoticeBanner } from "@/components/ui/PanelState";

interface FleetViewProps {
  isLoading: boolean;
  activePlanResult?: DispatchPlannerResult | null;
}

export function FleetView({
  isLoading,
  activePlanResult = null,
}: FleetViewProps) {
  return (
    <div className="space-y-5">
      <SimulatedNoticeBanner
        tone="amber"
        title="Simulated Fleet Roster"
        detail="Vehicle availability, payload utilization, and corridor labels are local scenario fixtures. Real GPS telemetry is not connected."
      />

      {activePlanResult && activePlanResult.assignedVehicles.length > 0 && (
        <section className="rounded-xl border border-cyan-500/30 bg-[#0b1324] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Active Plan Vehicle Assignments & Safe Route ETA ({activePlanResult.plan.planId})
              </h2>
              <p className="text-xs text-slate-400">
                Verified non-overlapping vehicle schedules and open Dijkstra routes
              </p>
            </div>
            <StatusBadge tone={activePlanResult.verification.accepted ? "emerald" : "critical"}>
              {activePlanResult.assignedVehicles.length} Assigned
            </StatusBadge>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {activePlanResult.assignedVehicles.map((assign) => {
              const route = activePlanResult.deliveryRoutes.find(
                (r) => r.legId === assign.legId
              );
              return (
                <div
                  key={assign.legId}
                  className="rounded-lg border border-slate-800 bg-[#081020] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-cyan-300">
                      {assign.callsign} → {assign.destinationName}
                    </span>
                    <StatusBadge tone="blue">{assign.requestId}</StatusBadge>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-slate-300">
                    Payload {assign.payloadKg} / {assign.maxCapacityKg} kg · ETA{" "}
                    {assign.departureOffsetMinutes + assign.estimatedMinutes}m (transit{" "}
                    {assign.estimatedMinutes}m)
                  </div>
                  {route && (
                    <div className="mt-1 font-mono text-[11px] text-slate-400">
                      Safe Route: {route.segmentNames.join(" → ")} ({route.totalDistanceKm} km)
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <FleetPanel isLoading={isLoading} />
    </div>
  );
}
