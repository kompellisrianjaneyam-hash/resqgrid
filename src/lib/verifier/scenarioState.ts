import {
  AFFECTED_LOCATIONS,
  EMERGENCY_REQUESTS,
  FLEET_VEHICLES,
  SCENARIO_META,
  SIMULATED_WEATHER_SEVERITY,
  WAREHOUSES,
} from "@/lib/data";
import type {
  AuthoritativeScenarioState,
  RouteSegmentRef,
} from "./types";

/**
 * Authoritative River Basin Flood route network segments used by PlanGuard.
 * Includes both passable corridors and closed/submerged bridges.
 */
export const AUTHORITATIVE_ROUTE_SEGMENTS: RouteSegmentRef[] = [
  {
    id: "seg-north-ridge-spur",
    name: "North Ridge Spur",
    fromNodeId: "wh-01",
    toNodeId: "loc-04",
    distanceKm: 11.4,
    estimatedMinutes: 22,
    isClosed: false,
    maxWaterDepthCm: 45,
    requiresFloodCapable: true,
  },
  {
    id: "seg-amphibious-channel-west",
    name: "Amphibious Basin Channel (North-Central)",
    fromNodeId: "wh-01",
    toNodeId: "loc-01",
    distanceKm: 14.8,
    estimatedMinutes: 34,
    isClosed: false,
    maxWaterDepthCm: 115,
    requiresFloodCapable: true,
  },
  {
    id: "seg-east-elevated-bypass",
    name: "East Elevated Bypass",
    fromNodeId: "wh-02",
    toNodeId: "loc-02",
    distanceKm: 13.2,
    estimatedMinutes: 28,
    isClosed: false,
    maxWaterDepthCm: 22,
    requiresFloodCapable: false,
  },
  {
    id: "seg-delta-market-arterial",
    name: "Delta Market Arterial",
    fromNodeId: "wh-02",
    toNodeId: "loc-06",
    distanceKm: 16.5,
    estimatedMinutes: 31,
    isClosed: false,
    maxWaterDepthCm: 35,
    requiresFloodCapable: false,
  },
  {
    id: "seg-east-causeway-bridge",
    name: "East Causeway Bridge",
    fromNodeId: "wh-02",
    toNodeId: "loc-03",
    distanceKm: 12.1,
    estimatedMinutes: 26,
    isClosed: true,
    closureReason:
      "East Causeway Bridge submerged at 140 cm flood crest; structural clearance suspended.",
    maxWaterDepthCm: 140,
    requiresFloodCapable: true,
  },
  {
    id: "seg-south-highground-cedar",
    name: "South Highground Perimeter Road",
    fromNodeId: "wh-03",
    toNodeId: "loc-08",
    distanceKm: 9.6,
    estimatedMinutes: 19,
    isClosed: false,
    maxWaterDepthCm: 25,
    requiresFloodCapable: false,
  },
  {
    id: "seg-south-west-levee-waterway",
    name: "South-West Levee Waterway",
    fromNodeId: "wh-03",
    toNodeId: "loc-05",
    distanceKm: 15.2,
    estimatedMinutes: 38,
    isClosed: false,
    maxWaterDepthCm: 95,
    requiresFloodCapable: true,
  },
];

export function buildAuthoritativeScenarioState(): AuthoritativeScenarioState {
  return {
    scenarioId: SCENARIO_META.id,
    warehouses: WAREHOUSES,
    vehicles: FLEET_VEHICLES,
    locations: AFFECTED_LOCATIONS,
    requests: EMERGENCY_REQUESTS,
    routeSegments: AUTHORITATIVE_ROUTE_SEGMENTS,
    unitWeightKgByCategory: {
      potable_water: 12,
      emergency_rations: 1.5,
      medical_kits: 8,
      power_comms: 45,
      shelter_blankets: 6,
    },
    maxDeliveryWindowMinutes: 120,
    weatherSeverity: SIMULATED_WEATHER_SEVERITY,
  };
}
