import { SIMULATED_WEATHER_SEVERITY } from "@/lib/data";
import type { SimulatedWeatherSeverity } from "@/lib/types";
import { requiresFloodCapableVehicle } from "@/lib/planner";
import type { AuthoritativeScenarioState } from "@/lib/verifier";
import type { HazardAssessment, SpecialistRejectionReason } from "./types";

/**
 * Hazard Specialist: evaluates simulated weather/flood severity, identifies
 * closed corridors, and classifies flood-restricted vs passable locations.
 */
export function runHazardSpecialist(
  state: AuthoritativeScenarioState,
  weatherSeverity: SimulatedWeatherSeverity = SIMULATED_WEATHER_SEVERITY
): HazardAssessment {
  const start = Date.now();

  const closedSegments = state.routeSegments.filter((s) => s.isClosed);
  const closedSegmentIds = closedSegments.map((s) => s.id);
  const closedSegmentNames = closedSegments.map((s) => s.name);

  const floodRestrictedLocationIds: string[] = [];
  const passableLocationIds: string[] = [];

  for (const loc of state.locations) {
    if (requiresFloodCapableVehicle(loc)) {
      floodRestrictedLocationIds.push(loc.id);
    } else {
      passableLocationIds.push(loc.id);
    }
  }

  const rejectedItems: SpecialistRejectionReason[] = closedSegments.map(
    (seg) => ({
      entity: seg.name,
      reason:
        seg.closureReason ??
        `Closed corridor (max depth ${seg.maxWaterDepthCm} cm).`,
    })
  );

  const status = closedSegments.length > 0 ? "PARTIAL" : "ACCEPTED";

  return {
    weatherSeverity,
    closedSegmentIds,
    closedSegmentNames,
    floodRestrictedLocationIds,
    passableLocationIds,
    trace: {
      specialistId: "hazard",
      specialistName: "Hazard Specialist",
      inputProcessed: `${weatherSeverity.floodSeverityLevel} (+${weatherSeverity.riverCrestMeters}m crest), ${state.routeSegments.length} road segments, ${state.locations.length} locations`,
      decisionOrRecommendation: `Flagged ${closedSegments.length} closed corridor(s) and ${floodRestrictedLocationIds.length} flood-restricted location(s) requiring amphibious/high-clearance access.`,
      outputPassedToOrchestrator: `closedSegmentIds=[${closedSegmentIds.join(", ") || "none"}], floodRestricted=${floodRestrictedLocationIds.length}`,
      status,
      rejectedItems,
      durationMs: Math.max(1, Date.now() - start),
    },
  };
}
