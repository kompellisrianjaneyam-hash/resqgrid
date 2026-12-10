"use client";

import type { NavSectionId } from "@/lib/types";
import { KpiStrip } from "@/components/dashboard/KpiStrip";
import { TacticalMap } from "@/components/dashboard/TacticalMap";
import { RequestsPanel } from "@/components/dashboard/RequestsPanel";
import { FleetPanel } from "@/components/dashboard/FleetPanel";
import { PlanGuardPanel } from "@/components/dashboard/PlanGuardPanel";
import { ActivityFeed } from "@/components/dashboard/ActivityFeed";

interface OverviewViewProps {
  isLoading: boolean;
  onNavigate: (section: NavSectionId) => void;
}

export function OverviewView({ isLoading, onNavigate }: OverviewViewProps) {
  return (
    <div className="space-y-5">
      <KpiStrip isLoading={isLoading} />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-7">
          <TacticalMap isLoading={isLoading} />
          <RequestsPanel
            isLoading={isLoading}
            compact
            onViewAll={() => onNavigate("emergency-requests")}
          />
        </div>

        <div className="space-y-5 xl:col-span-5">
          <PlanGuardPanel
            isLoading={isLoading}
            onInspectDetails={() => onNavigate("planguard")}
          />
          <FleetPanel isLoading={isLoading} />
          <ActivityFeed isLoading={isLoading} />
        </div>
      </div>
    </div>
  );
}
