"use client";

import { AlertTriangleIcon, SearchIcon } from "./Icons";

interface LoadingPanelStateProps {
  label?: string;
  rows?: number;
}

export function LoadingPanelState({
  label = "Loading simulated operational snapshot...",
  rows = 4,
}: LoadingPanelStateProps) {
  return (
    <div
      className="flex flex-col gap-3 rounded-lg border border-slate-800/80 bg-[#081020] p-4"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center justify-between text-xs text-cyan-300/90">
        <span className="flex items-center gap-2 font-mono">
          <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-400" />
          {label}
        </span>
        <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
          Fixture Sync
        </span>
      </div>
      <div className="space-y-2.5">
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className="h-11 animate-pulse rounded-md border border-slate-800/60 bg-slate-900/60"
          />
        ))}
      </div>
    </div>
  );
}

interface EmptyPanelStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyPanelState({
  title,
  description,
  actionLabel,
  onAction,
}: EmptyPanelStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-700/80 bg-[#081020]/80 px-4 py-8 text-center">
      <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-slate-400">
        <SearchIcon className="h-4 w-4" />
      </div>
      <p className="text-sm font-medium text-slate-200">{title}</p>
      <p className="mt-1 max-w-xs text-xs text-slate-400">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-3 rounded-md border border-cyan-500/35 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-300 transition hover:bg-cyan-500/20"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

interface SimulatedNoticeBannerProps {
  title: string;
  detail: string;
  tone?: "cyan" | "amber";
}

export function SimulatedNoticeBanner({
  title,
  detail,
  tone = "cyan",
}: SimulatedNoticeBannerProps) {
  const styles =
    tone === "amber"
      ? "border-amber-500/30 bg-amber-500/10 text-amber-200"
      : "border-cyan-500/25 bg-cyan-500/10 text-cyan-200";

  return (
    <div
      className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 text-xs ${styles}`}
    >
      <AlertTriangleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-90" />
      <div className="leading-relaxed">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-wider">
          {title}:
        </span>{" "}
        <span className="text-slate-300">{detail}</span>
      </div>
    </div>
  );
}
