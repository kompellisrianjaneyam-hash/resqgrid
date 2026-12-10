import {
  findShortestOpenRoute,
  requiresFloodCapableVehicle,
} from "@/lib/planner";
import type { AffectedLocation } from "@/lib/types";
import type { AuthoritativeScenarioState } from "@/lib/verifier";
import type {
  FleetAssessment,
  HazardAssessment,
  RoutingAssessment,
  SafeRouteCandidate,
  SpecialistRejectionReason,
} from "./types";

/**
 * Routing Specialist: computes shortest open routes via the existing Dijkstra
 * router while respecting Hazard Specialist closures and Fleet capabilities.
 */
export function runRoutingSpecialist(
  state: AuthoritativeScenarioState,
  hazard: HazardAssessment,
  fleet: FleetAssessment
): RoutingAssessment {
  const start = Date.now();

  const safeRoutes: SafeRouteCandidate[] = [];
  const unreachableDestinations: Array<{
    location: AffectedLocation;
    reason: string;
  }> = [];

  const hasAnyFloodCapable = fleet.eligibleVehicles.some(
    (v) => v.floodFordingCapable
  );
  const hasAnyStandard = fleet.eligibleVehicles.length > 0;

  const closedSet = new Set(hazard.closedSegmentIds);
  const floodRestrictedSegSet = new Set(hazard.floodRestrictedSegmentIds);
  const effectiveSegments = state.routeSegments.map((seg) => ({
    ...seg,
    isClosed: seg.isClosed || closedSet.has(seg.id),
    requiresFloodCapable:
      seg.requiresFloodCapable || floodRestrictedSegSet.has(seg.id),
  }));

  const requestedLocationIds = new Set(state.requests.map((r) => r.locationId));

  for (const loc of state.locations) {
    if (!requestedLocationIds.has(loc.id)) continue;

    const floodRequired = requiresFloodCapableVehicle(loc);
    if (floodRequired && !hasAnyFloodCapable) {
      unreachableDestinations.push({
        location: loc,
        reason: `Requires flood-capable vehicle (${loc.waterDepthCm} cm, ${loc.accessCondition.replaceAll("_", " ")}), none available.`,
      });
      continue;
    }

    if (!hasAnyStandard) {
      unreachableDestinations.push({
        location: loc,
        reason: "No eligible vehicles cleared by Fleet Specialist.",
      });
      continue;
    }

    let bestForLoc: SafeRouteCandidate | null = null;

    for (const wh of state.warehouses) {
      const route = findShortestOpenRoute(
        wh.id,
        loc.id,
        effectiveSegments,
        floodRequired ? true : hasAnyFloodCapable
      );
      if (!route) continue;

      if (
        !bestForLoc ||
        route.totalDurationMinutes < bestForLoc.route.totalDurationMinutes
      ) {
        bestForLoc = {
          warehouseId: wh.id,
          destinationId: loc.id,
          destinationName: loc.name,
          floodCapableRequired: floodRequired,
          route,
        };
      }
    }

    if (bestForLoc) {
      safeRoutes.push(bestForLoc);
    } else {
      const closedNote =
        hazard.closedSegmentNames.length > 0
          ? `Closed corridor(s): ${hazard.closedSegmentNames.join(", ")}.`
          : "No connected open route in road graph.";
      unreachableDestinations.push({
        location: loc,
        reason: `No open connected Dijkstra path from any warehouse. ${closedNote}`,
      });
    }
  }

  const rejectedItems: SpecialistRejectionReason[] =
    unreachableDestinations.map(({ location, reason }) => ({
      entity: `${location.code} (${location.name})`,
      reason,
    }));

  const status =
    safeRoutes.length === 0
      ? "REJECTED"
      : unreachableDestinations.length > 0
      ? "PARTIAL"
      : "ACCEPTED";

  return {
    safeRoutes,
    unreachableDestinations,
    trace: {
      specialistId: "routing",
      specialistName: "Routing Specialist",
      inputProcessed: `${state.routeSegments.length} segments (${hazard.closedSegmentIds.length} closed), ${fleet.eligibleVehicles.length} eligible vehicles`,
      decisionOrRecommendation: `Computed ${safeRoutes.length} safe Dijkstra route(s); ${unreachableDestinations.length} destination(s) currently unreachable.`,
      outputPassedToOrchestrator: `safeRoutes=${safeRoutes.length}, unreachable=[${unreachableDestinations.map((u) => u.location.code).join(", ") || "none"}]`,
      status,
      rejectedItems,
      durationMs: Math.max(1, Date.now() - start),
    },
  };
}
