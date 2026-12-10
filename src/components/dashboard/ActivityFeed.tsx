"use client";

import { useMemo, useState } from "react";
import type { ActivityCategory } from "@/lib/types";
import { ACTIVITY_FEED } from "@/lib/data";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyPanelState, LoadingPanelState } from "@/components/ui/PanelState";

interface ActivityFeedProps {
  isLoading?: boolean;
}

const CATEGORY_TONE: Record<
  ActivityCategory,
  "cyan" | "emerald" | "blue" | "amber"
> = {
  INTAKE: "amber",
  PLANGUARD: "emerald",
  FLEET: "cyan",
  SCENARIO: "blue",
};

export function ActivityFeed({ isLoading = false }: ActivityFeedProps) {
  const [category, setCategory] = useState<ActivityCategory | "ALL">("ALL");

  const events = useMemo(() => {
    if (category === "ALL") return ACTIVITY_FEED;
    return ACTIVITY_FEED.filter((evt) => evt.category === category);
  }, [category]);

  return (
    <section
      aria-label="Operational activity feed"
      className="flex flex-col rounded-xl border border-slate-800/90 bg-[#0b1324] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-white">Activity Feed</h2>
            <StatusBadge tone="slate">Simulated Log</StatusBadge>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Recent emergency reports, plan verifications & scenario updates
          </p>
        </div>

        <div className="flex flex-wrap gap-1">
          {(["ALL", "INTAKE", "PLANGUARD", "FLEET", "SCENARIO"] as const).map(
            (cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-md border px-2 py-1 font-mono text-[10px] transition ${
                  category === cat
                    ? "border-cyan-500/40 bg-cyan-500/15 text-cyan-200"
                    : "border-slate-800 bg-[#081020] text-slate-400 hover:text-slate-200"
                }`}
              >
                {cat}
              </button>
            )
          )}
        </div>
      </div>

      <div className="mt-3">
        {isLoading ? (
          <LoadingPanelState label="Streaming simulated event timeline..." rows={4} />
        ) : events.length === 0 ? (
          <EmptyPanelState
            title="No events in this category"
            description="Try switching back to ALL operational categories."
            actionLabel="Show All Events"
            onAction={() => setCategory("ALL")}
          />
        ) : (
          <ol className="space-y-2.5">
            {events.map((evt) => (
              <li
                key={evt.id}
                className="rounded-lg border border-slate-800/80 bg-[#081020] p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StatusBadge tone={CATEGORY_TONE[evt.category]}>
                      {evt.category}
                    </StatusBadge>
                    <span className="text-xs font-medium text-white">
                      {evt.title}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500">
                    {evt.timestamp}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  {evt.description}
                </p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
