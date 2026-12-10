"use client";

import { FleetPanel } from "@/components/dashboard/FleetPanel";
import { SimulatedNoticeBanner } from "@/components/ui/PanelState";

interface FleetViewProps {
  isLoading: boolean;
}

export function FleetView({ isLoading }: FleetViewProps) {
  return (
    <div className="space-y-5">
      <SimulatedNoticeBanner
        tone="amber"
        title="Simulated Fleet Roster"
        detail="Vehicle availability, payload utilization, and corridor labels are local scenario fixtures. Real GPS telemetry is not connected."
      />
      <FleetPanel isLoading={isLoading} />
    </div>
  );
}
