"use client";

import { WAREHOUSES } from "@/lib/data";
import type { DispatchPlannerResult } from "@/lib/planner";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { LoadingPanelState, SimulatedNoticeBanner } from "@/components/ui/PanelState";

interface InventoryViewProps {
  isLoading: boolean;
  activePlanResult?: DispatchPlannerResult | null;
}

export function InventoryView({
  isLoading,
  activePlanResult = null,
}: InventoryViewProps) {
  return (
    <div className="space-y-5">
      <SimulatedNoticeBanner
        title="Simulated Depot Stock"
        detail="Inventory counts reflect static River Basin Flood baseline allocations across 3 staging warehouses."
      />

      {isLoading ? (
        <LoadingPanelState label="Loading warehouse inventory ledgers..." rows={4} />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {WAREHOUSES.map((wh) => (
            <section
              key={wh.id}
              className="rounded-xl border border-slate-800/90 bg-[#0b1324] p-4"
            >
              <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-cyan-300">
                      {wh.code}
                    </span>
                    <h2 className="text-sm font-semibold text-white">{wh.name}</h2>
                  </div>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                    {wh.sector} · {wh.coordinates.latLabel}, {wh.coordinates.lngLabel}
                  </p>
                </div>
                <StatusBadge
                  tone={wh.elevationStatus === "elevated_dry" ? "emerald" : "amber"}
                >
                  {wh.elevationStatus === "elevated_dry" ? "Dry Pad" : "Watch"}
                </StatusBadge>
              </div>

              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="text-slate-400">Total Stock Available</span>
                <span className="font-mono font-semibold text-white tabular-nums">
                  {wh.totalUnitsAvailable.toLocaleString("en-US")} units
                </span>
              </div>

              <div className="mt-3 space-y-2">
                {wh.inventory.map((item) => (
                  <div
                    key={`${wh.id}-${item.category}`}
                    className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-[#081020] px-3 py-2 text-xs"
                  >
                    <span className="text-slate-300">{item.label}</span>
                    <span className="font-mono font-medium text-cyan-200 tabular-nums">
                      {item.quantity.toLocaleString("en-US")} {item.unit}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {activePlanResult && (
        <section className="rounded-xl border border-slate-800/90 bg-[#0b1324] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Active Plan Stock Allocations & Unmet Demand ({activePlanResult.plan.planId})
              </h2>
              <p className="text-xs text-slate-400">
                Conserved allocations deducted from depot stock without over-spending
              </p>
            </div>
            <StatusBadge tone={activePlanResult.unmetDemand.length > 0 ? "amber" : "emerald"}>
              {activePlanResult.warehouseAllocations.length} Allocations ·{" "}
              {activePlanResult.unmetDemand.length} Unmet
            </StatusBadge>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="space-y-1.5">
              {activePlanResult.warehouseAllocations.map((alloc, i) => (
                <div
                  key={`${alloc.warehouseId}-${alloc.category}-${i}`}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#081020] px-3 py-2 text-xs"
                >
                  <span className="text-slate-200">
                    <span className="font-mono text-cyan-300">{alloc.warehouseCode}</span>{" "}
                    {alloc.label}
                  </span>
                  <span className="font-mono text-slate-300 tabular-nums">
                    -{alloc.allocatedQuantity} {alloc.unit} ({alloc.remainingQuantity} left)
                  </span>
                </div>
              ))}
            </div>
            <div className="space-y-1.5">
              {activePlanResult.unmetDemand.map((u) => (
                <div
                  key={u.requestId}
                  className="rounded-lg border border-amber-500/25 bg-amber-950/15 px-3 py-2 text-xs"
                >
                  <div className="font-mono font-semibold text-amber-200">
                    {u.requestId} · {u.locationName}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-300">{u.reason}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
