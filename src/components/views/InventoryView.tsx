"use client";

import { WAREHOUSES } from "@/lib/data";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { LoadingPanelState, SimulatedNoticeBanner } from "@/components/ui/PanelState";

interface InventoryViewProps {
  isLoading: boolean;
}

export function InventoryView({ isLoading }: InventoryViewProps) {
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
    </div>
  );
}
