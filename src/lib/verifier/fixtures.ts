import type { CandidateDeliveryPlan } from "./types";

export type InvalidFixtureKey =
  | "capacity_exceeded"
  | "insufficient_inventory"
  | "closed_bridge"
  | "overlapping_deliveries"
  | "unavailable_vehicle"
  | "invalid_destination";

export interface PlanScenarioFixture {
  key: string;
  title: string;
  description: string;
  expectedAccepted: boolean;
  plan: CandidateDeliveryPlan;
}

export const VALID_FEASIBLE_PLAN: CandidateDeliveryPlan = {
  planId: "PLN-CAND-VALID-01",
  scenarioId: "scn-river-basin-flood-2026",
  label: "Dual-Hub Verified Relief Dispatch (WH-01 Amphibious + WH-02 Arterial)",
  plannerClaimedValid: true,
  legs: [
    {
      legId: "LEG-01",
      requestId: "REQ-2041",
      warehouseId: "wh-01",
      destinationId: "loc-01",
      vehicleId: "veh-02",
      routeSegmentIds: ["seg-amphibious-channel-west"],
      departureOffsetMinutes: 0,
      cargo: [
        { category: "potable_water", label: "Potable Water Cases", quantity: 180, unit: "cases" },
        { category: "medical_kits", label: "Trauma & Cholera Kits", quantity: 25, unit: "kits" },
        { category: "emergency_rations", label: "MRE Rations", quantity: 400, unit: "packs" },
      ],
    },
    {
      legId: "LEG-02",
      requestId: "REQ-2046",
      warehouseId: "wh-02",
      destinationId: "loc-06",
      vehicleId: "veh-04",
      routeSegmentIds: ["seg-delta-market-arterial"],
      departureOffsetMinutes: 5,
      cargo: [
        { category: "shelter_blankets", label: "Thermal Shelter Kits", quantity: 180, unit: "kits" },
        { category: "potable_water", label: "Potable Water Cases", quantity: 220, unit: "cases" },
      ],
    },
  ],
};

export const INVALID_PLAN_FIXTURES: Record<InvalidFixtureKey, PlanScenarioFixture> = {
  capacity_exceeded: {
    key: "capacity_exceeded",
    title: "Vehicle Capacity Exceeded",
    description:
      "Planner claims 2,800 kg payload, but 350 water cases recalculate to 4,200 kg on a 3,200 kg amphibious carrier.",
    expectedAccepted: false,
    plan: {
      planId: "PLN-INV-CAP-01",
      scenarioId: "scn-river-basin-flood-2026",
      label: "Overloaded Amphibious Dispatch",
      plannerClaimedValid: true,
      legs: [
        {
          legId: "LEG-CAP-01",
          requestId: "REQ-2041",
          warehouseId: "wh-01",
          destinationId: "loc-01",
          vehicleId: "veh-02",
          routeSegmentIds: ["seg-amphibious-channel-west"],
          departureOffsetMinutes: 0,
          claimedPayloadWeightKg: 2800,
          cargo: [
            { category: "potable_water", label: "Potable Water Cases", quantity: 350, unit: "cases" },
          ],
        },
      ],
    },
  },
  insufficient_inventory: {
    key: "insufficient_inventory",
    title: "Insufficient Warehouse Inventory",
    description:
      "Attempts to allocate 5,000 water cases from WH-01 (only 1,850 available).",
    expectedAccepted: false,
    plan: {
      planId: "PLN-INV-STK-02",
      scenarioId: "scn-river-basin-flood-2026",
      label: "Over-Allocated Warehouse Stock",
      plannerClaimedValid: true,
      legs: [
        {
          legId: "LEG-STK-01",
          requestId: "REQ-2041",
          warehouseId: "wh-01",
          destinationId: "loc-01",
          vehicleId: "veh-02",
          routeSegmentIds: ["seg-amphibious-channel-west"],
          departureOffsetMinutes: 0,
          cargo: [
            { category: "potable_water", label: "Potable Water Cases", quantity: 5000, unit: "cases" },
          ],
        },
      ],
    },
  },
  closed_bridge: {
    key: "closed_bridge",
    title: "Closed Bridge Used",
    description:
      "Routes a dispatch across East Causeway Bridge, which is closed at 140 cm flood crest.",
    expectedAccepted: false,
    plan: {
      planId: "PLN-INV-BRG-03",
      scenarioId: "scn-river-basin-flood-2026",
      label: "Submerged Bridge Routing",
      plannerClaimedValid: true,
      legs: [
        {
          legId: "LEG-BRG-01",
          requestId: "REQ-2043",
          warehouseId: "wh-02",
          destinationId: "loc-03",
          vehicleId: "veh-05",
          routeSegmentIds: ["seg-east-causeway-bridge"],
          departureOffsetMinutes: 0,
          cargo: [
            { category: "potable_water", label: "Potable Water Cases", quantity: 80, unit: "cases" },
            { category: "power_comms", label: "Submersible Pump Control", quantity: 4, unit: "units" },
          ],
        },
      ],
    },
  },
  overlapping_deliveries: {
    key: "overlapping_deliveries",
    title: "Overlapping Vehicle Deliveries",
    description:
      "Double-books RQ-AMP-02 (veh-02) at t=0m and t=15m before its 34m transit + 15m turnaround completes.",
    expectedAccepted: false,
    plan: {
      planId: "PLN-INV-DBL-04",
      scenarioId: "scn-river-basin-flood-2026",
      label: "Double-Booked Vehicle Schedule",
      plannerClaimedValid: true,
      legs: [
        {
          legId: "LEG-DBL-01",
          requestId: "REQ-2041",
          warehouseId: "wh-01",
          destinationId: "loc-01",
          vehicleId: "veh-02",
          routeSegmentIds: ["seg-amphibious-channel-west"],
          departureOffsetMinutes: 0,
          cargo: [
            { category: "potable_water", label: "Potable Water Cases", quantity: 100, unit: "cases" },
          ],
        },
        {
          legId: "LEG-DBL-02",
          requestId: "REQ-2041",
          warehouseId: "wh-01",
          destinationId: "loc-01",
          vehicleId: "veh-02",
          routeSegmentIds: ["seg-amphibious-channel-west"],
          departureOffsetMinutes: 15,
          cargo: [
            { category: "medical_kits", label: "Trauma & Cholera Kits", quantity: 15, unit: "kits" },
          ],
        },
      ],
    },
  },
  unavailable_vehicle: {
    key: "unavailable_vehicle",
    title: "Unavailable Vehicle Assigned",
    description:
      "Assigns RQ-BOX-06 (veh-06), which is locked in maintenance for axle seal inspection.",
    expectedAccepted: false,
    plan: {
      planId: "PLN-INV-VEH-05",
      scenarioId: "scn-river-basin-flood-2026",
      label: "Maintenance-Locked Vehicle Dispatch",
      plannerClaimedValid: true,
      legs: [
        {
          legId: "LEG-VEH-01",
          requestId: "REQ-2048",
          warehouseId: "wh-03",
          destinationId: "loc-08",
          vehicleId: "veh-06",
          routeSegmentIds: ["seg-south-highground-cedar"],
          departureOffsetMinutes: 0,
          cargo: [
            { category: "shelter_blankets", label: "Thermal Shelter Kits", quantity: 90, unit: "kits" },
          ],
        },
      ],
    },
  },
  invalid_destination: {
    key: "invalid_destination",
    title: "Invalid Destination Reference",
    description:
      "Targets a non-existent destination ID (loc-99-ghost) not present in the authoritative scenario.",
    expectedAccepted: false,
    plan: {
      planId: "PLN-INV-DST-06",
      scenarioId: "scn-river-basin-flood-2026",
      label: "Unknown Destination Reference",
      plannerClaimedValid: true,
      legs: [
        {
          legId: "LEG-DST-01",
          requestId: "REQ-2046",
          warehouseId: "wh-02",
          destinationId: "loc-99-ghost",
          vehicleId: "veh-04",
          routeSegmentIds: ["seg-delta-market-arterial"],
          departureOffsetMinutes: 0,
          cargo: [
            { category: "potable_water", label: "Potable Water Cases", quantity: 100, unit: "cases" },
          ],
        },
      ],
    },
  },
};

export const DEMO_PLAN_FIXTURES: PlanScenarioFixture[] = [
  {
    key: "valid_feasible",
    title: "Valid Feasible Plan",
    description:
      "Dual-hub dispatch using flood-capable RQ-AMP-02 and dry-arterial RQ-UTL-04 within all capacity, stock, and corridor limits.",
    expectedAccepted: true,
    plan: VALID_FEASIBLE_PLAN,
  },
  ...Object.values(INVALID_PLAN_FIXTURES),
];
