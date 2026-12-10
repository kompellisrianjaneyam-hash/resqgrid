"use client";

import { computeKpiMetrics } from "@/lib/data";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface KpiStripProps {
  isLoading?: boolean;
}

export function KpiStrip({ isLoading = false }: KpiStripProps) {
  const metrics = computeKpiMetrics();

  const cards = [
    {
      label: "Active Emergency Requests",
      value: metrics.activeEmergencyRequests.toString(),
      subtext: "Across 9 basin locations",
      badge: "9 Sectors",
      tone: "blue" as const,
      accentBorder: "border-t-blue-500/70",
    },
    {
      label: "Critical Requests",
      value: metrics.criticalRequests.toString(),
      subtext: "Immediate life-safety priority",
      badge: "Priority 1",
      tone: "critical" as const,
      accentBorder: "border-t-red-500/80",
    },
    {
      label: "Available Vehicles",
      value: `${metrics.availableVehicles} / ${metrics.totalFleetVehicles}`,
      subtext: "2 en route (sim) · 1 staging · 1 maint",
      badge: "Fleet Ready",
      tone: "cyan" as const,
      accentBorder: "border-t-cyan-400/80",
    },
    {
      label: "Total Available Supplies",
      value: metrics.totalAvailableSupplies.toLocaleString("en-US"),
      subtext: "Units across 3 elevated depots",
      badge: "3 Depots",
      tone: "amber" as const,
      accentBorder: "border-t-amber-400/80",
    },
    {
      label: "Verified Delivery Plans",
      value: metrics.verifiedDeliveryPlans.toString(),
      subtext: "PlanGuard enforced (3 rejected)",
      badge: "Simulated",
      tone: "emerald" as const,
      accentBorder: "border-t-emerald-400/80",
    },
  ];

  if (isLoading) {
    return (
      <section
        aria-label="Key operational metrics loading"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
      >
        {cards.map((card) => (
          <div
            key={card.label}
            className="h-28 animate-pulse rounded-xl border border-slate-800/80 bg-[#0b1324] p-4"
          >
            <div className="h-3 w-28 rounded bg-slate-800" />
            <div className="mt-4 h-7 w-16 rounded bg-slate-800" />
            <div className="mt-3 h-2.5 w-36 rounded bg-slate-800/70" />
          </div>
        ))}
      </section>
    );
  }

  return (
    <section
      aria-label="Key operational metrics"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
    >
      {cards.map((card) => (
        <div
          key={card.label}
          className={`rounded-xl border border-slate-800/90 border-t-2 ${card.accentBorder} bg-[#0b1324] p-4 shadow-sm transition hover:border-slate-700`}
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-medium text-slate-400">
              {card.label}
            </span>
            <StatusBadge tone={card.tone}>{card.badge}</StatusBadge>
          </div>
          <div className="mt-3 font-mono text-2xl font-semibold tracking-tight text-white tabular-nums">
            {card.value}
          </div>
          <p className="mt-1.5 text-[11px] text-slate-400">{card.subtext}</p>
        </div>
      ))}
    </section>
  );
}
