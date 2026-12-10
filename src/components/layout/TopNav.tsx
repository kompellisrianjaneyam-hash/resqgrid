"use client";

import { useState } from "react";
import type { DisasterScenarioMeta, OperationalNotification } from "@/lib/types";
import { useCoordinatorAuth } from "@/components/auth/CoordinatorAuthProvider";
import { BellIcon, MenuIcon } from "@/components/ui/Icons";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface TopNavProps {
  scenario: DisasterScenarioMeta;
  sectionTitle: string;
  notifications: OperationalNotification[];
  onMarkAllNotificationsRead: () => void;
  onOpenMobileMenu: () => void;
  isSimulatingLoad: boolean;
  onToggleSimulatingLoad: () => void;
}

export function TopNav({
  scenario,
  sectionTitle,
  notifications,
  onMarkAllNotificationsRead,
  onOpenMobileMenu,
  isSimulatingLoad,
  onToggleSimulatingLoad,
}: TopNavProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const unreadCount = notifications.filter((n) => !n.read).length;
  const { user, firebaseStatus, setAuthModalOpen } = useCoordinatorAuth();
  const isFirebaseReady =
    Boolean(firebaseStatus?.clientConfigured) &&
    Boolean(firebaseStatus?.serverConfigured);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#081020]/95 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Left: Mobile trigger + Active Disaster Scenario */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="rounded-lg border border-slate-800 bg-slate-900/70 p-2 text-slate-300 hover:border-slate-700 hover:text-white lg:hidden"
            aria-label="Open navigation menu"
          >
            <MenuIcon className="h-4 w-4" />
          </button>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                Scenario:
              </span>
              <h1 className="text-sm font-semibold tracking-tight text-white sm:text-base">
                {scenario.name}
              </h1>
              <StatusBadge tone="cyan" dot>
                {scenario.incidentCode}
              </StatusBadge>
              <span className="hidden text-xs text-slate-500 xl:inline">
                / {sectionTitle}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {scenario.regionLabel} · Snapshot {scenario.lastSnapshotAt}
            </p>
          </div>
        </div>

        {/* Right: Operational Status, UI State Preview, Notifications, Coordinator Profile */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          {/* Operational Status */}
          <div className="hidden items-center gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 sm:flex">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            <div className="leading-none">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-200">
                {scenario.operationalStatus}
              </div>
              <div className="mt-0.5 font-mono text-[9px] uppercase tracking-wider text-amber-300/75">
                Simulated Data Mode
              </div>
            </div>
          </div>

          {/* Local Loading State Preview Button (honest UI preview) */}
          <button
            type="button"
            onClick={onToggleSimulatingLoad}
            title="Preview panel loading skeleton state locally"
            className={`hidden rounded-lg border px-2.5 py-1.5 font-mono text-[11px] transition md:inline-flex items-center gap-1.5 ${
              isSimulatingLoad
                ? "border-cyan-400/50 bg-cyan-500/20 text-cyan-200"
                : "border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-slate-600 hover:text-white"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isSimulatingLoad ? "animate-pulse bg-cyan-300" : "bg-slate-500"
              }`}
            />
            {isSimulatingLoad ? "Loading Preview: ON" : "Preview Loading"}
          </button>

          {/* Notifications Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-expanded={notifOpen}
              aria-label="Toggle notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/80 text-slate-300 transition hover:border-slate-700 hover:text-white"
            >
              <BellIcon className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 font-mono text-[10px] font-semibold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-700/80 bg-[#0b1428] p-3 shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <div>
                    <span className="text-xs font-semibold text-white">
                      Operational Alerts
                    </span>
                    <span className="ml-2 font-mono text-[10px] uppercase text-cyan-300/80">
                      Simulated
                    </span>
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={onMarkAllNotificationsRead}
                      className="text-[11px] font-medium text-cyan-400 hover:text-cyan-300"
                    >
                      Mark all read
                    </button>
                  )}
                </div>

                <div className="mt-2 max-h-64 space-y-2 overflow-y-auto">
                  {notifications.map((item) => (
                    <div
                      key={item.id}
                      className={`rounded-lg border p-2.5 text-xs ${
                        item.read
                          ? "border-slate-800/70 bg-slate-900/40 text-slate-400"
                          : "border-slate-700/80 bg-slate-900/90 text-slate-200"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-white">
                          {item.title}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {item.timestamp}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                        {item.detail}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Coordinator Profile / Auth Trigger */}
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="flex items-center gap-2.5 rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 transition hover:border-cyan-500/40"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-md border border-blue-500/35 bg-blue-600/20 font-mono text-xs font-semibold text-blue-200">
              {user?.email ? user.email.slice(0, 2).toUpperCase() : "AR"}
            </div>
            <div className="hidden text-left leading-tight sm:block">
              <div className="text-xs font-medium text-slate-100">
                {user?.email ?? "Coordinator Sign-In"}
              </div>
              <div className="font-mono text-[10px] text-slate-400">
                {user
                  ? "Authenticated · Firestore"
                  : isFirebaseReady
                  ? "Sign in required"
                  : "Local-Only Mode"}
              </div>
            </div>
          </button>
        </div>
      </div>
    </header>
  );
}
