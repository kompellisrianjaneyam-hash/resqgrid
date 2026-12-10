import type { ReactNode } from "react";

export type BadgeTone =
  | "critical"
  | "amber"
  | "cyan"
  | "blue"
  | "emerald"
  | "slate";

const TONE_CLASSES: Record<BadgeTone, string> = {
  critical:
    "bg-red-500/15 text-red-300 border-red-500/30",
  amber:
    "bg-amber-500/15 text-amber-300 border-amber-500/30",
  cyan:
    "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
  blue:
    "bg-blue-500/15 text-blue-300 border-blue-500/30",
  emerald:
    "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  slate:
    "bg-slate-500/15 text-slate-300 border-slate-500/25",
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  critical: "bg-red-400",
  amber: "bg-amber-400",
  cyan: "bg-cyan-400",
  blue: "bg-blue-400",
  emerald: "bg-emerald-400",
  slate: "bg-slate-400",
};

interface StatusBadgeProps {
  tone: BadgeTone;
  children: ReactNode;
  dot?: boolean;
  className?: string;
}

export function StatusBadge({
  tone,
  children,
  dot = false,
  className = "",
}: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium tracking-wide uppercase whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      {dot && (
        <span
          className={`h-1.5 w-1.5 rounded-full shrink-0 ${DOT_CLASSES[tone]}`}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}
