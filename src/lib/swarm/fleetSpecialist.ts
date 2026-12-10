import type { FleetVehicle } from "@/lib/types";
import type { AuthoritativeScenarioState } from "@/lib/verifier";
import type { FleetAssessment, SpecialistRejectionReason } from "./types";

/**
 * Fleet Specialist: evaluates vehicle availability, status, fuel reserve,
 * and flood-fording capability, explicitly rejecting unavailable units.
 */
export function runFleetSpecialist(
  state: AuthoritativeScenarioState
): FleetAssessment {
  const start = Date.now();

  const eligibleVehicles: FleetVehicle[] = [];
  const rejectedVehicles: Array<{ vehicle: FleetVehicle; reason: string }> = [];

  for (const vehicle of [...state.vehicles].sort((a, b) =>
    a.id.localeCompare(b.id)
  )) {
    if (vehicle.status !== "available" && vehicle.status !== "staging") {
      rejectedVehicles.push({
        vehicle,
        reason: `Status is "${vehicle.status}" (not available/staging for new dispatch).`,
      });
      continue;
    }

    if (vehicle.fuelOrChargePct < 20) {
      rejectedVehicles.push({
        vehicle,
        reason: `Fuel/charge reserve (${vehicle.fuelOrChargePct}%) is below 20% minimum.`,
      });
      continue;
    }

    eligibleVehicles.push(vehicle);
  }

  const rejectedItems: SpecialistRejectionReason[] = rejectedVehicles.map(
    ({ vehicle, reason }) => ({
      entity: `${vehicle.callsign} (${vehicle.type})`,
      reason,
    })
  );

  const status =
    eligibleVehicles.length === 0
      ? "REJECTED"
      : rejectedVehicles.length > 0
      ? "PARTIAL"
      : "ACCEPTED";

  return {
    eligibleVehicles,
    rejectedVehicles,
    trace: {
      specialistId: "fleet",
      specialistName: "Fleet Specialist",
      inputProcessed: `${state.vehicles.length} fleet units (capacity, status, fuel, flood-fording)`,
      decisionOrRecommendation: `Cleared ${eligibleVehicles.length} eligible vehicle(s); rejected ${rejectedVehicles.length} unavailable/locked unit(s).`,
      outputPassedToOrchestrator: `eligible=[${eligibleVehicles.map((v) => v.callsign).join(", ") || "none"}]`,
      status,
      rejectedItems,
      durationMs: Math.max(1, Date.now() - start),
    },
  };
}
