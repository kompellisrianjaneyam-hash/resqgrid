"use client";

import { useEffect, useState } from "react";
import type {
  EmergencyRequest,
  NavSectionId,
  OperationalNotification,
} from "@/lib/types";
import { INITIAL_NOTIFICATIONS, SCENARIO_META } from "@/lib/data";
import type { DispatchPlannerResult } from "@/lib/planner";
import type { SwarmCoordinationResult } from "@/lib/swarm";
import { buildPersistedReceiptRecord } from "@/lib/firebase/receiptTypes";
import type { PersistedDecisionReceipt } from "@/lib/firebase/receiptTypes";
import { VALID_FEASIBLE_PLAN, verifyCandidatePlan } from "@/lib/verifier";
import type {
  CandidateDeliveryPlan,
  VerificationResult,
} from "@/lib/verifier";
import {
  CoordinatorAuthProvider,
  useCoordinatorAuth,
} from "@/components/auth/CoordinatorAuthProvider";
import { NAV_ITEMS, Sidebar } from "./Sidebar";
import { TopNav } from "./TopNav";
import { OverviewView } from "@/components/views/OverviewView";
import { LiveOperationsView } from "@/components/views/LiveOperationsView";
import { RequestsView } from "@/components/views/RequestsView";
import { InventoryView } from "@/components/views/InventoryView";
import { FleetView } from "@/components/views/FleetView";
import { PlanGuardView } from "@/components/views/PlanGuardView";
import { ReceiptsView } from "@/components/views/ReceiptsView";
import { SettingsView } from "@/components/views/SettingsView";

const INITIAL_SESSION_RECEIPT: PersistedDecisionReceipt =
  buildPersistedReceiptRecord(
    VALID_FEASIBLE_PLAN,
    verifyCandidatePlan(VALID_FEASIBLE_PLAN, {
      verifiedAt: "2026-12-10T12:22:00Z",
    }),
    null,
    "session_local"
  );

function CommandShellInner() {
  const [activeSection, setActiveSection] = useState<NavSectionId>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isSimulatingLoad, setIsSimulatingLoad] = useState(false);
  const [notifications, setNotifications] = useState<OperationalNotification[]>(
    INITIAL_NOTIFICATIONS
  );
  const [receipts, setReceipts] = useState<PersistedDecisionReceipt[]>([
    INITIAL_SESSION_RECEIPT,
  ]);
  const [validatedIntakeRequests, setValidatedIntakeRequests] = useState<
    EmergencyRequest[]
  >([]);
  const [activePlanResult, setActivePlanResult] =
    useState<DispatchPlannerResult | null>(null);
  const [swarmResult, setSwarmResult] =
    useState<SwarmCoordinationResult | null>(null);

  const { idToken, firebaseStatus } = useCoordinatorAuth();
  const serverReady = Boolean(firebaseStatus?.serverConfigured);

  useEffect(() => {
    if (!idToken || !serverReady) return;
    fetch("/api/receipts", {
      headers: { Authorization: `Bearer ${idToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            available?: boolean;
            receipts?: PersistedDecisionReceipt[];
          } | null
        ) => {
          if (data?.available && Array.isArray(data.receipts) && data.receipts.length > 0) {
            setReceipts(data.receipts);
          }
        }
      )
      .catch(() => undefined);
  }, [idToken, serverReady]);

  const handleRecordVerification = (
    plan: CandidateDeliveryPlan,
    verification: VerificationResult
  ) => {
    const localReceipt = buildPersistedReceiptRecord(
      plan,
      verification,
      null,
      "session_local"
    );
    setReceipts((prev) => [localReceipt, ...prev].slice(0, 50));

    if (idToken && serverReady) {
      fetch("/api/receipts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(localReceipt),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((res: { persisted?: boolean; receipt?: PersistedDecisionReceipt } | null) => {
          if (res?.persisted && res.receipt) {
            setReceipts((prev) => [
              res.receipt!,
              ...prev.filter((r) => r.verificationId !== res.receipt!.verificationId),
            ]);
          }
        })
        .catch(() => undefined);
    }
  };

  const handleReceiptAdded = (receipt: PersistedDecisionReceipt) => {
    setReceipts((prev) => [receipt, ...prev].slice(0, 50));
  };

  const handleValidatedIntakeRequest = (request: EmergencyRequest) => {
    setValidatedIntakeRequests((prev) =>
      prev.some((r) => r.id === request.id) ? prev : [request, ...prev]
    );

    if (idToken && serverReady) {
      fetch("/api/requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(request),
      }).catch(() => undefined);
    }
  };

  const activeNavLabel =
    NAV_ITEMS.find((item) => item.id === activeSection)?.label ?? "Overview";

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const renderSection = () => {
    switch (activeSection) {
      case "overview":
        return (
          <OverviewView
            isLoading={isSimulatingLoad}
            onNavigate={setActiveSection}
            validatedIntakeRequests={validatedIntakeRequests}
            activePlanResult={activePlanResult}
            receipts={receipts}
            swarmResult={swarmResult}
          />
        );
      case "live-operations":
        return (
          <LiveOperationsView
            isLoading={isSimulatingLoad}
            onVerificationRecorded={handleRecordVerification}
            onPlanUpdated={setActivePlanResult}
          />
        );
      case "emergency-requests":
        return (
          <RequestsView
            isLoading={isSimulatingLoad}
            extraRequests={validatedIntakeRequests}
            onValidatedRequest={handleValidatedIntakeRequest}
          />
        );
      case "inventory":
        return (
          <InventoryView
            isLoading={isSimulatingLoad}
            activePlanResult={activePlanResult}
          />
        );
      case "fleet-management":
        return (
          <FleetView
            isLoading={isSimulatingLoad}
            activePlanResult={activePlanResult}
          />
        );
      case "planguard":
        return (
          <PlanGuardView
            isLoading={isSimulatingLoad}
            extraRequests={validatedIntakeRequests}
            onVerificationRecorded={handleRecordVerification}
            onPlanApprovedReceipt={handleReceiptAdded}
            onPlanGenerated={setActivePlanResult}
            onSwarmCoordinated={setSwarmResult}
          />
        );
      case "decision-receipts":
        return <ReceiptsView isLoading={isSimulatingLoad} receipts={receipts} />;
      case "settings":
        return (
          <SettingsView
            isSimulatingLoad={isSimulatingLoad}
            onToggleSimulatingLoad={() => setIsSimulatingLoad((prev) => !prev)}
          />
        );
      default:
        return (
          <OverviewView
            isLoading={isSimulatingLoad}
            onNavigate={setActiveSection}
          />
        );
    }
  };

  return (
    <div className="flex min-h-screen bg-[#060c18] text-slate-100">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopNav
          scenario={SCENARIO_META}
          sectionTitle={activeNavLabel}
          notifications={notifications}
          onMarkAllNotificationsRead={handleMarkAllRead}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          isSimulatingLoad={isSimulatingLoad}
          onToggleSimulatingLoad={() => setIsSimulatingLoad((prev) => !prev)}
        />

        <main className="flex-1 p-4 sm:p-6">{renderSection()}</main>
      </div>
    </div>
  );
}

export function CommandShell() {
  return (
    <CoordinatorAuthProvider>
      <CommandShellInner />
    </CoordinatorAuthProvider>
  );
}
