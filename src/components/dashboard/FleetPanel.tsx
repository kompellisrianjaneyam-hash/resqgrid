"use client";

import { useMemo, useState } from "react";
import type { VehicleStatus } from "@/lib/types";
import { FLEET_VEHICLES } from "@/lib/data";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyPanelState, LoadingPanelState } from "@/components/ui/PanelState";

interface FleetPanelProps {
  isLoading?: boolean;
}

const VEHICLE_STATUS_META: Record<
  VehicleStatus,
  { label: string; tone: "emerald" | "cyan" | "amber" | "slate" }
> = {
  available: { label: "Available", tone: "emerald" },
  en_route_sim: { label: "En Route (Sim)", tone: "cyan" },
  staging: { label: "Staging", tone: "amber" },
  maintenance: { label: "Maintenance", tone: "slate" },
};

export function FleetPanel({ isLoading = false }: FleetPanelProps) {
  const [statusFilter, setStatusFilter] = useState<VehicleStatus | "all">("all");

  const filteredVehicles = useMemo(() => {
    if (statusFilter === "all") return FLEET_VEHICLES;
    return FLEET_VEHICLES.filter((v) => v.status === statusFilter);
  }, [statusFilter]);

  return (
    <section
      aria-label="Fleet availability and capacity"
      className="flex flex-col rounded-xl border border-slate-800/90 bg-[#0b1324] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-white">Fleet Readiness</h2>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-300 tabular-nums">
              {FLEET_VEHICLES.length} Units
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Payload limits, flood-fording rating & simulated assignments
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as VehicleStatus | "all")
          }
          aria-label="Filter fleet by availability"
          className="rounded-lg border border-slate-800 bg-[#070f1e] px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-500/50 focus:outline-none"
        >
          <option value="all">All Units (6)</option>
          <option value="available">Available</option>
          <option value="en_route_sim">En Route (Sim)</option>
          <option value="staging">Staging</option>
          <option value="maintenance">Maintenance</option>
        </select>
      </div>

      <div className="mt-3">
        {isLoading ? (
          <LoadingPanelState label="Loading simulated fleet roster..." rows={4} />
        ) : filteredVehicles.length === 0 ? (
          <EmptyPanelState
            title="No vehicles match filter"
            description="No fleet units currently have the selected status."
            actionLabel="Show All Units"
            onAction={() => setStatusFilter("all")}
          />
        ) : (
          <div className="space-y-2.5">
            {filteredVehicles.map((vehicle) => {
              const meta = VEHICLE_STATUS_META[vehicle.status];
              const loadPct = Math.round(
                (vehicle.currentLoadKg / vehicle.maxCapacityKg) * 100
              );

              return (
                <div
                  key={vehicle.id}
                  className="rounded-lg border border-slate-800/80 bg-[#081020] p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-cyan-300">
                          {vehicle.callsign}
                        </span>
                        <span className="text-xs font-medium text-white">
                          {vehicle.type}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                        {vehicle.corridorLabel}
                      </p>
                    </div>
                    <StatusBadge tone={meta.tone} dot>
                      {meta.label}
                    </StatusBadge>
                  </div>

                  {/* Capacity & Fuel Bar */}
                  <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <div className="mb-1 flex justify-between font-mono text-[10px] text-slate-400 tabular-nums">
                        <span>Payload</span>
                        <span>
                          {vehicle.currentLoadKg.toLocaleString("en-US")} /{" "}
                          {vehicle.maxCapacityKg.toLocaleString("en-US")} kg ({loadPct}%)
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400"
                          style={{ width: `${Math.min(loadPct, 100)}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between font-mono text-[11px] text-slate-400 sm:justify-end sm:gap-3">
                      <span>Fuel/Charge: {vehicle.fuelOrChargePct}%</span>
                      <span
                        className={
                          vehicle.floodFordingCapable
                            ? "text-cyan-300"
                            : "text-slate-500"
                        }
                      >
                        {vehicle.floodFordingCapable
                          ? "Flood-Capable"
                          : "Standard Clearance"}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
