"use client";

import type { PlanScenarioFixture } from "@/lib/verifier";
import { ShieldCheckIcon } from "@/components/ui/Icons";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface FixtureRunnerSectionProps {
  fixtures: PlanScenarioFixture[];
  selectedKey: string;
  onSelectFixture: (fixture: PlanScenarioFixture) => void;
  onGenerateSwarmPlan: () => void;
  onRunVerification: () => void;
  onRunAllFixtures: () => void;
}

export function FixtureRunnerSection({
  fixtures,
  selectedKey,
  onSelectFixture,
  onGenerateSwarmPlan,
  onRunVerification,
  onRunAllFixtures,
}: FixtureRunnerSectionProps) {
  return (
    <section className="rounded-xl border border-slate-800/90 bg-[#0b1324] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-500/35 bg-cyan-500/10 text-cyan-300">
            <ShieldCheckIcon className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">
              Deterministic Planner & Verification Runner
            </h2>
            <p className="text-xs text-slate-400">
              Priority-aware allocation + Dijkstra open-route solver + mandatory PlanGuard verification.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onGenerateSwarmPlan}
            className="rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-3.5 py-2 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-500/30"
          >
            Run Swarm & Generate Plan
          </button>
          <button
            type="button"
            onClick={onRunVerification}
            className="rounded-lg border border-cyan-400/50 bg-cyan-500/20 px-3.5 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/30"
          >
            Run PlanGuard Verification
          </button>
          <button
            type="button"
            onClick={onRunAllFixtures}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:text-white"
          >
            Verify All {fixtures.length} Fixtures
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {fixtures.map((fixture) => {
          const isSelected = fixture.key === selectedKey;
          return (
            <button
              key={fixture.key}
              type="button"
              onClick={() => onSelectFixture(fixture)}
              className={`rounded-lg border p-3 text-left transition ${
                isSelected
                  ? "border-cyan-400/60 bg-cyan-500/10"
                  : "border-slate-800 bg-[#081020] hover:border-slate-700"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">
                  {fixture.title}
                </span>
                <StatusBadge
                  tone={fixture.expectedAccepted ? "emerald" : "critical"}
                >
                  {fixture.expectedAccepted ? "Valid" : "Invalid"}
                </StatusBadge>
              </div>
              <p className="mt-1 line-clamp-2 text-[11px] text-slate-400">
                {fixture.description}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
