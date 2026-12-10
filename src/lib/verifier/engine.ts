import type {
  AffectedLocation,
  EmergencyRequest,
  FleetVehicle,
  SupplyCategory,
  Warehouse,
} from "@/lib/types";
import {
  MIN_DISPATCH_FUEL_PCT,
  TURNAROUND_BUFFER_MINUTES,
  getFloodDepthThresholdCm,
} from "./types";
import type {
  AuthoritativeScenarioState,
  CandidateDeliveryPlan,
  PlannedDispatchLeg,
  RouteSegmentRef,
  VerificationCheckItem,
  VerificationResult,
  VerificationViolation,
  VerificationWarning,
} from "./types";
import { buildAuthoritativeScenarioState } from "./scenarioState";

export interface VerifyPlanOptions {
  /** Optional fixed timestamp for deterministic testing */
  verifiedAt?: string;
  /** Optional custom scenario state; defaults to authoritative River Basin Flood state */
  scenarioState?: AuthoritativeScenarioState;
}

function buildDeterministicVerificationId(planId: string, legCount: number): string {
  let hash = 2166136261;
  const seed = `${planId}:${legCount}`;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, "0");
  return `PGV-${hex}`;
}

function verifyLegReferences(
  leg: PlannedDispatchLeg,
  warehouse: Warehouse | undefined,
  vehicle: FleetVehicle | undefined,
  destination: AffectedLocation | undefined,
  request: EmergencyRequest | undefined,
  violations: VerificationViolation[]
): boolean {
  let failed = false;
  if (!warehouse) {
    failed = true;
    violations.push({
      code: "INVALID_WAREHOUSE_REF",
      severity: "critical",
      affectedEntity: `${leg.legId}:${leg.warehouseId}`,
      message: `Warehouse "${leg.warehouseId}" does not exist in authoritative scenario.`,
    });
  }
  if (!vehicle) {
    failed = true;
    violations.push({
      code: "INVALID_VEHICLE_REF",
      severity: "critical",
      affectedEntity: `${leg.legId}:${leg.vehicleId}`,
      message: `Vehicle "${leg.vehicleId}" does not exist in authoritative fleet roster.`,
    });
  }
  if (!destination) {
    failed = true;
    violations.push({
      code: "INVALID_DESTINATION_REF",
      severity: "critical",
      affectedEntity: `${leg.legId}:${leg.destinationId}`,
      message: `Destination "${leg.destinationId}" is not a valid affected location.`,
    });
  }
  if (!request) {
    failed = true;
    violations.push({
      code: "INVALID_REQUEST_REF",
      severity: "error",
      affectedEntity: `${leg.legId}:${leg.requestId}`,
      message: `Emergency request "${leg.requestId}" does not exist in authoritative intake.`,
    });
  } else if (destination && request.locationId !== destination.id) {
    failed = true;
    violations.push({
      code: "INVALID_DESTINATION_REF",
      severity: "error",
      affectedEntity: `${leg.legId}:${leg.destinationId}`,
      message: `Request "${request.id}" belongs to "${request.locationId}", not "${destination.id}".`,
    });
  }
  return failed;
}

function verifyLegInventory(
  leg: PlannedDispatchLeg,
  warehouse: Warehouse,
  inventoryLedger: Map<string, Map<SupplyCategory, number>>,
  violations: VerificationViolation[]
): boolean {
  let failed = false;
  const stockMap = inventoryLedger.get(warehouse.id);
  if (leg.cargo.length === 0) {
    failed = true;
    violations.push({
      code: "INSUFFICIENT_WAREHOUSE_INVENTORY",
      severity: "error",
      affectedEntity: leg.legId,
      message: `Leg "${leg.legId}" has no cargo items allocated.`,
    });
  }
  for (const item of leg.cargo) {
    if (item.quantity <= 0) {
      failed = true;
      violations.push({
        code: "INSUFFICIENT_WAREHOUSE_INVENTORY",
        severity: "error",
        affectedEntity: `${warehouse.code}:${item.category}`,
        message: `Invalid non-positive quantity (${item.quantity}) requested for ${item.label}.`,
      });
      continue;
    }
    const currentAvailable = stockMap?.get(item.category) ?? 0;
    const remaining = currentAvailable - item.quantity;
    if (remaining < 0) {
      failed = true;
      violations.push({
        code: "INSUFFICIENT_WAREHOUSE_INVENTORY",
        severity: "critical",
        affectedEntity: `${warehouse.code}:${item.category}`,
        message: `${warehouse.code} (${warehouse.name}) has ${currentAvailable} ${item.unit} of ${item.label}, cannot allocate ${item.quantity} ${item.unit} (shortfall ${Math.abs(remaining)}).`,
      });
    } else {
      stockMap?.set(item.category, remaining);
    }
  }
  return failed;
}

function verifyLegRouteAndClosures(
  leg: PlannedDispatchLeg,
  segmentMap: Map<string, RouteSegmentRef>,
  violations: VerificationViolation[]
): {
  resolvedSegments: RouteSegmentRef[];
  connectivityFailed: boolean;
  closureFailed: boolean;
} {
  const resolvedSegments: RouteSegmentRef[] = [];
  let connectivityFailed = false;
  let closureFailed = false;

  if (leg.routeSegmentIds.length === 0) {
    connectivityFailed = true;
    violations.push({
      code: "ROUTE_DISCONNECTED",
      severity: "critical",
      affectedEntity: leg.legId,
      message: `Leg "${leg.legId}" does not specify any route segments.`,
    });
    return { resolvedSegments, connectivityFailed, closureFailed };
  }

  for (const segId of leg.routeSegmentIds) {
    const seg = segmentMap.get(segId);
    if (!seg) {
      connectivityFailed = true;
      violations.push({
        code: "ROUTE_DISCONNECTED",
        severity: "critical",
        affectedEntity: `${leg.legId}:${segId}`,
        message: `Route segment "${segId}" does not exist in authoritative road network.`,
      });
    } else {
      resolvedSegments.push(seg);
    }
  }

  if (resolvedSegments.length === leg.routeSegmentIds.length) {
    const firstSeg = resolvedSegments[0];
    const lastSeg = resolvedSegments[resolvedSegments.length - 1];
    let chainBroken = false;
    for (let i = 1; i < resolvedSegments.length; i += 1) {
      if (resolvedSegments[i - 1].toNodeId !== resolvedSegments[i].fromNodeId) {
        chainBroken = true;
        break;
      }
    }
    if (
      firstSeg.fromNodeId !== leg.warehouseId ||
      lastSeg.toNodeId !== leg.destinationId ||
      chainBroken
    ) {
      connectivityFailed = true;
      violations.push({
        code: "ROUTE_DISCONNECTED",
        severity: "critical",
        affectedEntity: leg.legId,
        message: `Route segments [${leg.routeSegmentIds.join(" -> ")}] do not form a connected path from ${leg.warehouseId} to ${leg.destinationId}.`,
      });
    }

    for (const seg of resolvedSegments) {
      if (seg.isClosed) {
        closureFailed = true;
        violations.push({
          code: "ROAD_OR_BRIDGE_CLOSED",
          severity: "critical",
          affectedEntity: seg.name,
          message:
            seg.closureReason ??
            `Corridor "${seg.name}" is closed and impassable.`,
        });
      }
    }
  }

  return { resolvedSegments, connectivityFailed, closureFailed };
}

/**
 * Independent deterministic PlanGuard verifier.
 * Recalculates all physical, inventory, route, and scheduling constraints from
 * authoritative scenario state, ignoring any planner-claimed validity or weights.
 */
export function verifyCandidatePlan(
  plan: CandidateDeliveryPlan,
  options: VerifyPlanOptions = {}
): VerificationResult {
  const state = options.scenarioState ?? buildAuthoritativeScenarioState();
  const verifiedAt = options.verifiedAt ?? "2026-12-10T12:22:00Z";
  const verificationId = buildDeterministicVerificationId(
    plan.planId,
    plan.legs.length
  );

  const violations: VerificationViolation[] = [];
  const warnings: VerificationWarning[] = [];

  const warehouseMap = new Map(state.warehouses.map((w) => [w.id, w]));
  const vehicleMap = new Map(state.vehicles.map((v) => [v.id, v]));
  const locationMap = new Map(state.locations.map((l) => [l.id, l]));
  const requestMap = new Map(state.requests.map((r) => [r.id, r]));
  const segmentMap = new Map(state.routeSegments.map((s) => [s.id, s]));

  const inventoryLedger = new Map<string, Map<SupplyCategory, number>>();
  for (const wh of state.warehouses) {
    const stock = new Map<SupplyCategory, number>();
    for (const item of wh.inventory) {
      stock.set(item.category, (stock.get(item.category) ?? 0) + item.quantity);
    }
    inventoryLedger.set(wh.id, stock);
  }

  const vehicleSchedule = new Map<
    string,
    Array<{ legId: string; startMin: number; endMin: number }>
  >();

  let refCheckFailed = false;
  let inventoryCheckFailed = false;
  let capacityCheckFailed = false;
  let availabilityCheckFailed = false;
  let doubleBookingFailed = false;
  let routeConnectivityFailed = false;
  let roadClosureFailed = false;
  let compatibilityFailed = false;
  let feasibilityFailed = false;

  if (plan.legs.length === 0) {
    feasibilityFailed = true;
    violations.push({
      code: "DELIVERY_UNFEASIBLE",
      severity: "error",
      affectedEntity: plan.planId,
      message: "Candidate plan contains zero dispatch legs.",
    });
  }

  for (const leg of plan.legs) {
    const warehouse = warehouseMap.get(leg.warehouseId);
    const vehicle = vehicleMap.get(leg.vehicleId);
    const destination = locationMap.get(leg.destinationId);
    const request = requestMap.get(leg.requestId);

    if (
      verifyLegReferences(
        leg,
        warehouse,
        vehicle,
        destination,
        request,
        violations
      )
    ) {
      refCheckFailed = true;
    }

    if (
      warehouse &&
      verifyLegInventory(leg, warehouse, inventoryLedger, violations)
    ) {
      inventoryCheckFailed = true;
    }

    let recalculatedPayloadKg = 0;
    for (const item of leg.cargo) {
      const unitWeight = state.unitWeightKgByCategory[item.category] ?? 0;
      recalculatedPayloadKg += Math.max(0, item.quantity) * unitWeight;
    }

    if (vehicle) {
      if (recalculatedPayloadKg > vehicle.maxCapacityKg) {
        capacityCheckFailed = true;
        violations.push({
          code: "VEHICLE_CAPACITY_EXCEEDED",
          severity: "critical",
          affectedEntity: vehicle.callsign,
          message: `${vehicle.callsign} recalculated payload is ${recalculatedPayloadKg.toLocaleString("en-US")} kg, exceeding ${vehicle.maxCapacityKg.toLocaleString("en-US")} kg limit by ${(recalculatedPayloadKg - vehicle.maxCapacityKg).toLocaleString("en-US")} kg.`,
        });
      } else if (recalculatedPayloadKg >= vehicle.maxCapacityKg * 0.9) {
        warnings.push({
          code: "HIGH_PAYLOAD_UTILIZATION",
          affectedEntity: vehicle.callsign,
          message: `${vehicle.callsign} payload utilization is ${Math.round((recalculatedPayloadKg / vehicle.maxCapacityKg) * 100)}% (${recalculatedPayloadKg} / ${vehicle.maxCapacityKg} kg).`,
        });
      }

      if (vehicle.status !== "available" && vehicle.status !== "staging") {
        availabilityCheckFailed = true;
        violations.push({
          code: "VEHICLE_UNAVAILABLE",
          severity: "critical",
          affectedEntity: vehicle.callsign,
          message: `${vehicle.callsign} (${vehicle.type}) has status "${vehicle.status}" and is unavailable for new dispatch.`,
        });
      }
    }

    const { resolvedSegments, connectivityFailed, closureFailed } =
      verifyLegRouteAndClosures(leg, segmentMap, violations);
    if (connectivityFailed) routeConnectivityFailed = true;
    if (closureFailed) roadClosureFailed = true;

    const recalculatedMinutes = resolvedSegments.reduce(
      (sum, seg) => sum + seg.estimatedMinutes,
      0
    );
    const legStart = leg.departureOffsetMinutes;
    const legEnd =
      legStart + Math.max(10, recalculatedMinutes) + TURNAROUND_BUFFER_MINUTES;

    if (vehicle) {
      const existing = vehicleSchedule.get(vehicle.id) ?? [];
      for (const slot of existing) {
        if (legStart < slot.endMin && slot.startMin < legEnd) {
          doubleBookingFailed = true;
          violations.push({
            code: "VEHICLE_DOUBLE_BOOKED",
            severity: "critical",
            affectedEntity: vehicle.callsign,
            message: `${vehicle.callsign} assigned overlapping windows: ${leg.legId} (${legStart}–${legEnd}m) overlaps ${slot.legId} (${slot.startMin}–${slot.endMin}m).`,
          });
        }
      }
      existing.push({ legId: leg.legId, startMin: legStart, endMin: legEnd });
      vehicleSchedule.set(vehicle.id, existing);
    }

    if (request) {
      const requestedCategories = new Set(
        request.requestedSupplies.map((s) => s.category)
      );
      for (const item of leg.cargo) {
        if (!requestedCategories.has(item.category)) {
          compatibilityFailed = true;
          violations.push({
            code: "SUPPLY_INCOMPATIBLE_WITH_DESTINATION",
            severity: "error",
            affectedEntity: `${request.id}:${item.category}`,
            message: `Supply "${item.label}" (${item.category}) is not requested or compatible with ${request.locationName} (${request.id}).`,
          });
        }
      }
    }

    if (vehicle && destination) {
      const weatherThresholdCm = getFloodDepthThresholdCm(state.weatherSeverity);
      const weatherRestrictedSegment = resolvedSegments.find(
        (s) => s.requiresFloodCapable || s.maxWaterDepthCm >= weatherThresholdCm
      );
      const needsFloodCapable =
        destination.accessCondition === "boat_or_amphibious" ||
        destination.accessCondition === "high_clearance_only" ||
        destination.accessCondition === "corridor_flooded" ||
        destination.waterDepthCm > 55 ||
        Boolean(weatherRestrictedSegment);

      if (needsFloodCapable && !vehicle.floodFordingCapable) {
        feasibilityFailed = true;
        violations.push({
          code: "DELIVERY_UNFEASIBLE",
          severity: "critical",
          affectedEntity: `${vehicle.callsign}->${destination.code}`,
          message: weatherRestrictedSegment
            ? `${vehicle.callsign} (${vehicle.type}) lacks flood-fording capability required for ${weatherRestrictedSegment.name} (${weatherRestrictedSegment.maxWaterDepthCm} cm >= ${weatherThresholdCm} cm ${state.weatherSeverity?.floodSeverityLevel ?? "SEVERE_CREST"} threshold).`
            : `${vehicle.callsign} (${vehicle.type}) lacks flood-fording capability required for ${destination.name} (${destination.waterDepthCm} cm water depth, ${destination.accessCondition.replaceAll("_", " ")}).`,
        });
      }

      if (legStart + recalculatedMinutes > state.maxDeliveryWindowMinutes) {
        feasibilityFailed = true;
        violations.push({
          code: "DELIVERY_UNFEASIBLE",
          severity: "error",
          affectedEntity: leg.legId,
          message: `Recalculated arrival at ${legStart + recalculatedMinutes}m exceeds ${state.maxDeliveryWindowMinutes}m operational window.`,
        });
      }

      if (vehicle.fuelOrChargePct < MIN_DISPATCH_FUEL_PCT) {
        feasibilityFailed = true;
        violations.push({
          code: "DELIVERY_UNFEASIBLE",
          severity: "error",
          affectedEntity: vehicle.callsign,
          message: `${vehicle.callsign} fuel/charge (${vehicle.fuelOrChargePct}%) is below ${MIN_DISPATCH_FUEL_PCT}% minimum dispatch reserve.`,
        });
      }
    }
  }

  const checks: VerificationCheckItem[] = [
    {
      id: "rule-refs",
      ruleCode: "REF_INTEGRITY",
      ruleName: "Entity & Reference Integrity",
      status: refCheckFailed ? "failed" : "passed",
      detail: refCheckFailed
        ? "One or more warehouse, vehicle, request, or destination references are invalid."
        : "All warehouse, vehicle, request, and destination IDs verified against scenario state.",
    },
    {
      id: "rule-inventory",
      ruleCode: "INVENTORY_CONSERVATION",
      ruleName: "Inventory Conservation & Non-Negative Stock",
      status: inventoryCheckFailed ? "failed" : "passed",
      detail: inventoryCheckFailed
        ? "Cumulative cargo allocation exceeds available warehouse stock."
        : "All warehouse stock balances remain non-negative after cumulative leg allocations.",
    },
    {
      id: "rule-capacity",
      ruleCode: "VEHICLE_CAPACITY",
      ruleName: "Recalculated Vehicle Payload Capacity",
      status: capacityCheckFailed ? "failed" : "passed",
      detail: capacityCheckFailed
        ? "Independently recalculated cargo weight exceeds vehicle payload limit."
        : "Independently recalculated cargo weights are within each vehicle's max kg envelope.",
    },
    {
      id: "rule-availability",
      ruleCode: "VEHICLE_AVAILABILITY",
      ruleName: "Vehicle Availability & Readiness",
      status: availabilityCheckFailed ? "failed" : "passed",
      detail: availabilityCheckFailed
        ? "Plan assigns a vehicle that is in maintenance or already en route."
        : "All assigned vehicles are available or staged for immediate dispatch.",
    },
    {
      id: "rule-double-book",
      ruleCode: "NO_DOUBLE_BOOKING",
      ruleName: "Vehicle Non-Overlapping Schedule",
      status: doubleBookingFailed ? "failed" : "passed",
      detail: doubleBookingFailed
        ? "Same vehicle assigned to overlapping delivery time windows."
        : "Zero overlapping vehicle schedules detected across all legs.",
    },
    {
      id: "rule-connectivity",
      ruleCode: "ROUTE_CONNECTIVITY",
      ruleName: "Route Network Connectivity",
      status: routeConnectivityFailed ? "failed" : "passed",
      detail: routeConnectivityFailed
        ? "Assigned route segments do not form a connected path from warehouse to destination."
        : "All route segment chains connect origin warehouse to target destination.",
    },
    {
      id: "rule-closures",
      ruleCode: "ROAD_CLOSURES",
      ruleName: "Road & Bridge Closure Clearance",
      status: roadClosureFailed ? "failed" : "passed",
      detail: roadClosureFailed
        ? "Plan routes through a closed or submerged bridge/corridor."
        : "No closed bridges or suspended corridors used.",
    },
    {
      id: "rule-compatibility",
      ruleCode: "SUPPLY_COMPATIBILITY",
      ruleName: "Supply-to-Destination Compatibility",
      status: compatibilityFailed ? "failed" : "passed",
      detail: compatibilityFailed
        ? "Cargo includes supplies incompatible with or unrequested by destination."
        : "All cargo categories match destination emergency request requirements.",
    },
    {
      id: "rule-feasibility",
      ruleCode: "DELIVERY_FEASIBILITY",
      ruleName: "Flood-Fording, Fuel & Window Feasibility",
      status: feasibilityFailed ? "failed" : "passed",
      detail: feasibilityFailed
        ? "Delivery fails flood-fording clearance, reserve fuel, or time-window constraints."
        : "Flood-fording capability, reserve fuel, and delivery window constraints satisfied.",
    },
  ];

  const accepted = violations.length === 0;
  const passedCount = checks.filter((c) => c.status === "passed").length;
  const summary = accepted
    ? `ACCEPTED: Plan ${plan.planId} passed all ${checks.length}/${checks.length} PlanGuard deterministic checks.`
    : `REJECTED: Plan ${plan.planId} failed with ${violations.length} violation(s) (${passedCount}/${checks.length} rules passed).`;

  return {
    accepted,
    verificationId,
    planId: plan.planId,
    verifiedAt,
    checks,
    violations,
    warnings,
    summary,
  };
}
