"use client";

import type { ComponentType, SVGProps } from "react";
import type { NavSectionId } from "@/lib/types";
import {
  AlertTriangleIcon,
  CloseIcon,
  OverviewIcon,
  RadarIcon,
  ReceiptIcon,
  ResqGridLogo,
  SettingsIcon,
  ShieldCheckIcon,
  TruckIcon,
  WarehouseIcon,
} from "@/components/ui/Icons";

export interface NavItemConfig {
  id: NavSectionId;
  label: string;
  badge?: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
}

export const NAV_ITEMS: NavItemConfig[] = [
  { id: "overview", label: "Overview", icon: OverviewIcon },
  { id: "live-operations", label: "Live Operations", badge: "SIM", icon: RadarIcon },
  { id: "emergency-requests", label: "Emergency Requests", badge: "9", icon: AlertTriangleIcon },
  { id: "inventory", label: "Inventory", badge: "3", icon: WarehouseIcon },
  { id: "fleet-management", label: "Fleet Management", badge: "6", icon: TruckIcon },
  { id: "planguard", label: "PlanGuard", badge: "ON", icon: ShieldCheckIcon },
  { id: "decision-receipts", label: "Decision Receipts", icon: ReceiptIcon },
  { id: "settings", label: "Settings", icon: SettingsIcon },
];

interface SidebarProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeSection,
  onSelectSection,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const renderNav = () => (
    <div className="flex h-full flex-col bg-[#081020] text-slate-200 border-r border-slate-800/80">
      {/* RESQGRID Brand Header */}
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-4">
        <div className="flex items-center gap-3">
          <ResqGridLogo className="h-8 w-8 shrink-0" />
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-semibold tracking-wider text-white">
                RESQGRID
              </span>
              <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1 py-0.2 font-mono text-[9px] font-semibold uppercase tracking-widest text-cyan-300">
                v0.1
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Disaster Logistics You Can Verify
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label="Close navigation menu"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Group */}
      <div className="flex-1 overflow-y-auto px-3 py-4">
        <div className="mb-2 px-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
          Command Modules
        </div>
        <nav className="space-y-1" aria-label="Command Centre Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectSection(item.id);
                  onCloseMobile();
                }}
                aria-current={isActive ? "page" : undefined}
                className={`group flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium transition ${
                  isActive
                    ? "border border-cyan-500/30 bg-gradient-to-r from-blue-600/20 via-cyan-500/10 to-transparent text-white shadow-[inset_2px_0_0_0_#22d3ee]"
                    : "border border-transparent text-slate-400 hover:border-slate-800 hover:bg-slate-900/70 hover:text-slate-100"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 shrink-0 transition ${
                      isActive
                        ? "text-cyan-400"
                        : "text-slate-500 group-hover:text-slate-300"
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {item.badge && (
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                      isActive
                        ? "bg-cyan-500/20 text-cyan-200"
                        : "bg-slate-800/80 text-slate-400"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* CalmOps & PlanGuard Footer Status */}
      <div className="border-t border-slate-800/80 p-3">
        <div className="rounded-lg border border-slate-800 bg-[#0b152a] p-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              PlanGuard Core
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-medium text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              ENFORCED
            </span>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
            CalmOps mode active. Verifier-Enforced Dispatch scaffold running on simulated fixtures.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{renderNav()}</aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-68 max-w-[85vw]">{renderNav()}</aside>
        </div>
      )}
    </>
  );
}
