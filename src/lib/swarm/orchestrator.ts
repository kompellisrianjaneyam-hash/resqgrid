import { SIMULATED_WEATHER_SEVERITY } from "@/lib/data";
import { generateDeterministicDispatchPlan } from "@/lib/planner";
import { buildAuthoritativeScenarioState } from "@/lib/verifier";
import { runFleetSpecialist } from "./fleetSpecialist";
import { runHazardSpecialist } from "./hazardSpecialist";
import { runRoutingSpecialist } from "./routingSpecialist";
import { runSupplySpecialist } from "./supplySpecialist";
import type {
  SpecialistExecutionTrace,
  SpecialistRejectionReason,
  SwarmCoordinationResult,
  SwarmRunOptions,
} from "./types";

/**
 * Relief Coordination Orchestrator: coordinates Hazard, Supply, Fleet, and
 * Routing specialists, invokes the deterministic dispatch planner, and enforces
 * independent PlanGuard verification before returning the coordinated plan.
 */
export function runReliefCoordinationSwarm(
  options: SwarmRunOptions = {}
): SwarmCoordinationResult {
  const start = Date.now();
  const state = options.scenarioState ?? buildAuthoritativeScenarioState();
  const weather = options.weatherSeverity ?? SIMULATED_WEATHER_SEVERITY;
  const verifiedAt = options.verifiedAt ?? new Date().toISOString();

  const hazardAssessment = runHazardSpecialist(state, weather);
  const supplyAssessment = runSupplySpecialist(state);
  const fleetAssessment = runFleetSpecialist(state);
  const routingAssessment = runRoutingSpecialist(
    state,
    hazardAssessment,
    fleetAssessment
  );

  // Invoke existing deterministic dispatch planner with specialist-derived constraints
  const plannerResult = generateDeterministicDispatchPlan({
    scenarioState: state,
    verifiedAt,
    planId: options.planId ?? "PLN-SWARM-RBF-01",
    preFilteredVehicles: fleetAssessment.eligibleVehicles,
    closedSegmentIds: hazardAssessment.closedSegmentIds,
    floodRestrictedSegmentIds: hazardAssessment.floodRestrictedSegmentIds,
  });

  const orchestratorRejections: SpecialistRejectionReason[] = [
    ...plannerResult.verification.violations.map((v) => ({
      entity: v.affectedEntity,
      reason: `${v.code}: ${v.message}`,
    })),
    ...plannerResult.unmetDemand.map((u) => ({
      entity: `${u.requestId} (${u.locationName})`,
      reason: u.reason,
    })),
  ];

  const orchestratorTrace: SpecialistExecutionTrace = {
    specialistId: "orchestrator",
    specialistName: "Relief Coordination Orchestrator",
    inputProcessed: `4 specialist assessments + ${state.requests.length} requests`,
    decisionOrRecommendation: `Generated ${plannerResult.plan.planId} (${plannerResult.totalPlannedDeliveries} deliveries, ${plannerResult.criticalDemandCoverage.coveragePct}% critical coverage) and verified via PlanGuard (${plannerResult.verification.accepted ? "PASS" : "REJECTED"}).`,
    outputPassedToOrchestrator: `PlanGuard=${plannerResult.verification.accepted ? "PASS" : "REJECTED"} (${plannerResult.verification.verificationId}), deliveries=${plannerResult.totalPlannedDeliveries}, unmet=${plannerResult.unmetDemand.length}`,
    status: plannerResult.verification.accepted
      ? plannerResult.unmetDemand.length > 0
        ? "PARTIAL"
        : "ACCEPTED"
      : "REJECTED",
    rejectedItems: orchestratorRejections,
    durationMs: Math.max(1, plannerResult.planningDurationMs),
  };

  const specialistTraces: SpecialistExecutionTrace[] = [
    hazardAssessment.trace,
    supplyAssessment.trace,
    fleetAssessment.trace,
    routingAssessment.trace,
    orchestratorTrace,
  ];

  const explanation = [
    `Swarm coordinated ${state.requests.length} requests under ${weather.floodSeverityLevel} (+${weather.riverCrestMeters}m crest).`,
    `Hazard Specialist excluded ${hazardAssessment.closedSegmentIds.length} closed corridor(s);`,
    `Fleet Specialist cleared ${fleetAssessment.eligibleVehicles.length}/${state.vehicles.length} vehicles;`,
    `Routing Specialist found ${routingAssessment.safeRoutes.length} open Dijkstra route(s).`,
    `PlanGuard (${plannerResult.verification.verificationId}) verdict: ${plannerResult.verification.accepted ? "PASS" : "REJECTED"} for ${plannerResult.totalPlannedDeliveries} planned delivery leg(s).`,
  ].join(" ");

  return {
    coordinatedAt: verifiedAt,
    totalCoordinationMs: Math.max(1, Date.now() - start),
    hazardAssessment,
    supplyAssessment,
    fleetAssessment,
    routingAssessment,
    plannerResult,
    specialistTraces,
    explanation,
  };
}
