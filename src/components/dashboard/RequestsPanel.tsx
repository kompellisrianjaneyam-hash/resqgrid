"use client";

import { useMemo, useState } from "react";
import type { EmergencyRequest, RequestStatus, UrgencyLevel } from "@/lib/types";
import { EMERGENCY_REQUESTS } from "@/lib/data";
import { SearchIcon } from "@/components/ui/Icons";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyPanelState, LoadingPanelState } from "@/components/ui/PanelState";

interface RequestsPanelProps {
  isLoading?: boolean;
  compact?: boolean;
  onViewAll?: () => void;
  extraRequests?: EmergencyRequest[];
}

const URGENCY_BADGE: Record<UrgencyLevel, "critical" | "amber" | "blue"> = {
  critical: "critical",
  high: "amber",
  moderate: "blue",
};

const STATUS_META: Record<
  RequestStatus,
  { label: string; tone: "emerald" | "cyan" | "amber" | "critical" }
> = {
  dispatched_sim: { label: "Dispatched (Sim)", tone: "emerald" },
  verified_queued: { label: "Verified Queued", tone: "cyan" },
  pending_verification: { label: "Pending PlanGuard", tone: "amber" },
  blocked_corridor: { label: "Corridor Blocked", tone: "critical" },
};

export function RequestsPanel({
  isLoading = false,
  compact = false,
  onViewAll,
  extraRequests = [],
}: RequestsPanelProps) {
  const [urgencyFilter, setUrgencyFilter] = useState<UrgencyLevel | "all">("all");
  const [statusFilter, setStatusFilter] = useState<RequestStatus | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");

  const allRequests = useMemo(
    () => [...extraRequests, ...EMERGENCY_REQUESTS],
    [extraRequests]
  );

  const filteredRequests = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return allRequests.filter((req) => {
      if (urgencyFilter !== "all" && req.urgency !== urgencyFilter) return false;
      if (statusFilter !== "all" && req.status !== statusFilter) return false;
      if (!query) return true;
      const supplyMatch = req.requestedSupplies.some((s) =>
        s.label.toLowerCase().includes(query)
      );
      return (
        req.id.toLowerCase().includes(query) ||
        req.locationName.toLowerCase().includes(query) ||
        req.sector.toLowerCase().includes(query) ||
        supplyMatch
      );
    });
  }, [allRequests, urgencyFilter, statusFilter, searchQuery]);

  const visibleRequests = compact
    ? filteredRequests.slice(0, 5)
    : filteredRequests;

  const resetFilters = () => {
    setUrgencyFilter("all");
    setStatusFilter("all");
    setSearchQuery("");
  };

  return (
    <section
      aria-label="Emergency requests queue"
      className="flex flex-col rounded-xl border border-slate-800/90 bg-[#0b1324] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-white">
              Emergency Requests
            </h2>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-300 tabular-nums">
              {filteredRequests.length} / {allRequests.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Simulated intake queue sorted by operational priority
          </p>
        </div>

        {compact && onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="rounded-md border border-slate-700/80 bg-slate-900/70 px-2.5 py-1 text-xs font-medium text-cyan-300 transition hover:border-cyan-500/40 hover:bg-cyan-500/10"
          >
            Open Full Queue
          </button>
        )}
      </div>

      {/* Filter Controls */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[190px] flex-1">
          <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by ID, location, supply..."
            aria-label="Search emergency requests"
            className="w-full rounded-lg border border-slate-800 bg-[#070f1e] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
          />
        </div>

        <select
          value={urgencyFilter}
          onChange={(e) =>
            setUrgencyFilter(e.target.value as UrgencyLevel | "all")
          }
          aria-label="Filter by urgency"
          className="rounded-lg border border-slate-800 bg-[#070f1e] px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-500/50 focus:outline-none"
        >
          <option value="all">All Urgencies</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="moderate">Moderate</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as RequestStatus | "all")
          }
          aria-label="Filter by status"
          className="rounded-lg border border-slate-800 bg-[#070f1e] px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-500/50 focus:outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="pending_verification">Pending PlanGuard</option>
          <option value="verified_queued">Verified Queued</option>
          <option value="dispatched_sim">Dispatched (Sim)</option>
          <option value="blocked_corridor">Corridor Blocked</option>
        </select>
      </div>

      {/* Content */}
      <div className="mt-3">
        {isLoading ? (
          <LoadingPanelState label="Syncing simulated emergency intake..." rows={4} />
        ) : visibleRequests.length === 0 ? (
          <EmptyPanelState
            title="No matching emergency requests"
            description="No simulated requests match the current urgency, status, or search filter."
            actionLabel="Reset Filters"
            onAction={resetFilters}
          />
        ) : (
          <div className="space-y-2.5">
            {visibleRequests.map((req) => {
              const statusMeta = STATUS_META[req.status];
              return (
                <article
                  key={req.id}
                  className="rounded-lg border border-slate-800/80 bg-[#081020] p-3 transition hover:border-slate-700"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-cyan-300">
                          {req.id}
                        </span>
                        <h3 className="text-xs font-semibold text-white sm:text-sm">
                          {req.locationName}
                        </h3>
                        <span className="font-mono text-[11px] text-slate-400">
                          {req.sector}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">
                        {req.notes}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge tone={URGENCY_BADGE[req.urgency]} dot>
                        {req.urgency}
                      </StatusBadge>
                      <StatusBadge tone={statusMeta.tone}>
                        {statusMeta.label}
                      </StatusBadge>
                    </div>
                  </div>

                  {/* Supplies + Metadata */}
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/70 pt-2">
                    <div className="flex flex-wrap gap-1.5">
                      {req.requestedSupplies.map((supply) => (
                        <span
                          key={`${req.id}-${supply.category}`}
                          className="rounded border border-slate-800 bg-slate-900/90 px-2 py-0.5 font-mono text-[11px] text-slate-300"
                        >
                          {supply.quantity} {supply.unit} · {supply.label}
                        </span>
                      ))}
                    </div>
                    <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {req.peopleImpacted} affected · {req.reportedAt}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
