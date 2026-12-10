"use client";

import type { EmergencyRequest, NavSectionId } from "@/lib/types";
import type { DispatchPlannerResult } from "@/lib/planner";
import type { SwarmCoordinationResult } from "@/lib/swarm";
import type { PersistedDecisionReceipt } from "@/lib/firebase/receiptTypes";
import { WorkflowPipelineStrip } from "@/components/dashboard/WorkflowPipelineStrip";
import { KpiStrip } from "@/components/dashboard/KpiStrip";
import { TacticalMap } from "@/components/dashboard/TacticalMap";
import { RequestsPanel } from "@/components/dashboard/RequestsPanel";
import { FleetPanel } from "@/components/dashboard/FleetPanel";
import { PlanGuardPanel } from "@/components/dashboard/PlanGuardPanel";
import { ActivityFeed } from "@/components/dashboard/ActivityFeed";

interface OverviewViewProps {
  isLoading: boolean;
  onNavigate: (section: NavSectionId) => void;
  validatedIntakeRequests?: EmergencyRequest[];
  activePlanResult?: DispatchPlannerResult | null;
  receipts?: PersistedDecisionReceipt[];
  swarmResult?: SwarmCoordinationResult | null;
}

export function OverviewView({
  isLoading,
  onNavigate,
  validatedIntakeRequests = [],
  activePlanResult = null,
  receipts = [],
  swarmResult = null,
}: OverviewViewProps) {
  return (
    <div className="space-y-5">
      <WorkflowPipelineStrip
        validatedIntakeRequests={validatedIntakeRequests}
        activePlanResult={activePlanResult}
        receipts={receipts}
        swarmResult={swarmResult}
        onNavigate={onNavigate}
      />

      <KpiStrip isLoading={isLoading} />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-7">
          <TacticalMap isLoading={isLoading} />
          <RequestsPanel
            isLoading={isLoading}
            compact
            extraRequests={validatedIntakeRequests}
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
