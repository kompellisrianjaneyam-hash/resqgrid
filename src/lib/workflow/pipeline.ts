import type { EmergencyRequest, NavSectionId } from "@/lib/types";
import { EMERGENCY_REQUESTS, SIMULATED_WEATHER_SEVERITY, WAREHOUSES } from "@/lib/data";
import type { DispatchPlannerResult } from "@/lib/planner";
import type { SwarmCoordinationResult } from "@/lib/swarm";
import type { PersistedDecisionReceipt } from "@/lib/firebase/receiptTypes";

export type WorkflowStageStatus = "completed" | "active" | "pending";

export interface WorkflowStageItem {
  id: string;
  stepNumber: number;
  label: string;
  detail: string;
  status: WorkflowStageStatus;
  targetSection: NavSectionId;
}

export interface WorkflowPipelineSummary {
  stages: WorkflowStageItem[];
  approvedDeliveriesCount: number;
  validatedIntakeCount: number;
  hasVerifiedPlan: boolean;
  hasApprovedDelivery: boolean;
}

export function buildWorkflowPipelineSummary(params: {
  validatedIntakeRequests: EmergencyRequest[];
  activePlanResult: DispatchPlannerResult | null;
  receipts: PersistedDecisionReceipt[];
  swarmResult?: SwarmCoordinationResult | null;
}): WorkflowPipelineSummary {
  const {
    validatedIntakeRequests,
    activePlanResult,
    receipts,
    swarmResult = null,
  } = params;

  const totalRequests =
    EMERGENCY_REQUESTS.length + validatedIntakeRequests.length;
  const totalWarehouseUnits = WAREHOUSES.reduce(
    (sum, w) => sum + w.totalUnitsAvailable,
    0
  );

  const hasPlan = activePlanResult !== null;
  const hasSwarm = swarmResult !== null;
  const hasVerifiedPlan = Boolean(activePlanResult?.verification.accepted);
  const approvedReceipts = receipts.filter(
    (r) => r.coordinatorApproval?.approved
  );
  const hasApprovedDelivery = approvedReceipts.length > 0;

  const stages: WorkflowStageItem[] = [
    {
      id: "intake",
      stepNumber: 1,
      label: "Emergency Report",
      detail:
        validatedIntakeRequests.length > 0
          ? `${validatedIntakeRequests.length} field report(s) received`
          : "Radio/SMS intake ready",
      status: validatedIntakeRequests.length > 0 ? "completed" : "active",
      targetSection: "emergency-requests",
    },
    {
      id: "interpretation",
      stepNumber: 2,
      label: "Incident Interpretation",
      detail: "Gemini + Zod + deterministic fallback",
      status: validatedIntakeRequests.length > 0 ? "completed" : "active",
      targetSection: "emergency-requests",
    },
    {
      id: "hazard",
      stepNumber: 3,
      label: "Hazard Assessment",
      detail: hasSwarm
        ? `${swarmResult.hazardAssessment.closedSegmentIds.length} closed, ${swarmResult.hazardAssessment.floodRestrictedLocationIds.length} flood-restricted`
        : `${SIMULATED_WEATHER_SEVERITY.floodSeverityLevel} (+${SIMULATED_WEATHER_SEVERITY.riverCrestMeters}m)`,
      status: hasSwarm ? "completed" : "active",
      targetSection: "live-operations",
    },
    {
      id: "validated-request",
      stepNumber: 4,
      label: "Validated Request",
      detail: `${totalRequests} active request(s) queued`,
      status: "completed",
      targetSection: "emergency-requests",
    },
    {
      id: "supply-id",
      stepNumber: 5,
      label: "Supply Identification",
      detail: hasSwarm
        ? `${swarmResult.supplyAssessment.shortageCategories.length} shortage(s) flagged`
        : `${totalWarehouseUnits.toLocaleString("en-US")} units / 3 hubs`,
      status: "completed",
      targetSection: "inventory",
    },
    {
      id: "allocation",
      stepNumber: 6,
      label: "Inventory Allocation",
      detail: hasPlan
        ? `${activePlanResult!.warehouseAllocations.length} allocation(s), ${activePlanResult!.unmetDemand.length} unmet`
        : "Awaiting planner run",
      status: hasPlan ? "completed" : "pending",
      targetSection: "inventory",
    },
    {
      id: "fleet",
      stepNumber: 7,
      label: "Fleet Assignment",
      detail: hasPlan
        ? `${activePlanResult!.assignedVehicles.length} unit(s) assigned`
        : hasSwarm
        ? `${swarmResult.fleetAssessment.eligibleVehicles.length} unit(s) cleared`
        : "6 fleet units tracked",
      status: hasPlan ? "completed" : hasSwarm ? "active" : "pending",
      targetSection: "fleet-management",
    },
    {
      id: "routing",
      stepNumber: 8,
      label: "Safe Route Compute",
      detail: hasPlan
        ? `${activePlanResult!.deliveryRoutes.length} open Dijkstra route(s)`
        : "Closed bridge excluded",
      status: hasPlan ? "completed" : "pending",
      targetSection: "live-operations",
    },
    {
      id: "coordinated-plan",
      stepNumber: 9,
      label: "Coordinated Plan",
      detail: hasPlan
        ? `${activePlanResult!.plan.planId} (${activePlanResult!.totalPlannedDeliveries} legs)`
        : "Run Swarm Coordination",
      status: hasPlan ? "completed" : "pending",
      targetSection: "planguard",
    },
    {
      id: "planguard",
      stepNumber: 10,
      label: "PlanGuard Verify",
      detail: hasVerifiedPlan
        ? `PASS (${activePlanResult!.verification.verificationId})`
        : hasPlan
        ? "REJECTED — review violations"
        : "Independent check pending",
      status: hasVerifiedPlan ? "completed" : hasPlan ? "active" : "pending",
      targetSection: "planguard",
    },
    {
      id: "approval",
      stepNumber: 11,
      label: "Human Approval",
      detail: hasApprovedDelivery
        ? `Approved (${approvedReceipts[0].coordinatorApproval?.approvedByEmail})`
        : "Coordinator sign-off required",
      status: hasApprovedDelivery
        ? "completed"
        : hasVerifiedPlan
        ? "active"
        : "pending",
      targetSection: "planguard",
    },
    {
      id: "receipt",
      stepNumber: 12,
      label: "Delivery Record",
      detail: `${receipts.length} receipt(s) recorded`,
      status: receipts.length > 0 ? "completed" : "pending",
      targetSection: "decision-receipts",
    },
  ];

  return {
    stages,
    approvedDeliveriesCount: approvedReceipts.length,
    validatedIntakeCount: validatedIntakeRequests.length,
    hasVerifiedPlan,
    hasApprovedDelivery,
  };
}
