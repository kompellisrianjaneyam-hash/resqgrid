"use client";

import { useState } from "react";
import {
  AFFECTED_LOCATIONS,
  FLEET_VEHICLES,
  SIMULATED_ROUTES,
  WAREHOUSES,
} from "@/lib/data";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { LoadingPanelState, SimulatedNoticeBanner } from "@/components/ui/PanelState";

type SelectedMapEntity =
  | { kind: "warehouse"; id: string }
  | { kind: "vehicle"; id: string }
  | { kind: "location"; id: string };

interface TacticalMapProps {
  isLoading?: boolean;
  tall?: boolean;
}

export function TacticalMap({ isLoading = false, tall = false }: TacticalMapProps) {
  const [showRoutes, setShowRoutes] = useState(true);
  const [showVehicles, setShowVehicles] = useState(true);
  const [showFloodOverlay, setShowFloodOverlay] = useState(true);
  const [selected, setSelected] = useState<SelectedMapEntity>({
    kind: "location",
    id: "loc-01",
  });

  const renderInspector = () => {
    if (selected.kind === "warehouse") {
      const wh = WAREHOUSES.find((item) => item.id === selected.id);
      if (!wh) return null;
      return (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-500/30 bg-[#081020] px-3.5 py-2.5 text-xs">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono font-semibold text-cyan-300">{wh.code}</span>
              <span className="font-medium text-white">{wh.name}</span>
              <StatusBadge tone="blue">Warehouse</StatusBadge>
            </div>
            <p className="mt-0.5 font-mono text-[11px] text-slate-400">
              {wh.sector} · {wh.coordinates.latLabel}, {wh.coordinates.lngLabel} ·{" "}
              {wh.elevationStatus === "elevated_dry" ? "Elevated Dry Pad" : "Perimeter Watch"}
            </p>
          </div>
          <div className="text-right font-mono">
            <div className="text-sm font-semibold text-white tabular-nums">
              {wh.totalUnitsAvailable.toLocaleString("en-US")} units
            </div>
            <div className="text-[11px] text-slate-400">
              {wh.utilizationPct}% depot capacity utilized
            </div>
          </div>
        </div>
      );
    }

    if (selected.kind === "vehicle") {
      const veh = FLEET_VEHICLES.find((item) => item.id === selected.id);
      if (!veh) return null;
      return (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-cyan-500/30 bg-[#081020] px-3.5 py-2.5 text-xs">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono font-semibold text-cyan-300">{veh.callsign}</span>
              <span className="font-medium text-white">{veh.type}</span>
              <StatusBadge
                tone={
                  veh.status === "available"
                    ? "emerald"
                    : veh.status === "en_route_sim"
                    ? "cyan"
                    : veh.status === "staging"
                    ? "amber"
                    : "slate"
                }
              >
                {veh.status.replace("_", " ")}
              </StatusBadge>
            </div>
            <p className="mt-0.5 font-mono text-[11px] text-slate-400">
              Static Sim Position · {veh.corridorLabel} · {veh.coordinates.latLabel},{" "}
              {veh.coordinates.lngLabel}
            </p>
          </div>
          <div className="text-right font-mono">
            <div className="text-sm font-semibold text-white tabular-nums">
              {veh.currentLoadKg.toLocaleString("en-US")} /{" "}
              {veh.maxCapacityKg.toLocaleString("en-US")} kg
            </div>
            <div className="text-[11px] text-slate-400">
              Fuel/Charge {veh.fuelOrChargePct}% ·{" "}
              {veh.floodFordingCapable ? "Flood-Capable" : "Dry/Shallow Only"}
            </div>
          </div>
        </div>
      );
    }

    const loc = AFFECTED_LOCATIONS.find((item) => item.id === selected.id);
    if (!loc) return null;
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-700/80 bg-[#081020] px-3.5 py-2.5 text-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono font-semibold text-slate-300">{loc.code}</span>
            <span className="font-medium text-white">{loc.name}</span>
            <StatusBadge
              tone={
                loc.urgency === "critical"
                  ? "critical"
                  : loc.urgency === "high"
                  ? "amber"
                  : "blue"
              }
            >
              {loc.urgency}
            </StatusBadge>
          </div>
          <p className="mt-0.5 font-mono text-[11px] text-slate-400">
            {loc.sector} · Water Depth {loc.waterDepthCm} cm · Access:{" "}
            {loc.accessCondition.replaceAll("_", " ")}
          </p>
        </div>
        <div className="text-right font-mono">
          <div className="text-sm font-semibold text-white tabular-nums">
            {loc.populationAffected.toLocaleString("en-US")} impacted
          </div>
          <div className="text-[11px] text-slate-400">
            {loc.coordinates.latLabel}, {loc.coordinates.lngLabel}
          </div>
        </div>
      </div>
    );
  };

  if (isLoading) {
    return (
      <section className="rounded-xl border border-slate-800/90 bg-[#0b1324] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">
            River Basin Tactical Logistics Map
          </h2>
          <StatusBadge tone="cyan">Simulated Overlay</StatusBadge>
        </div>
        <LoadingPanelState label="Rendering simulated sector grid and flood contours..." rows={5} />
      </section>
    );
  }

  return (
    <section
      aria-label="Disaster logistics tactical map"
      className="flex flex-col rounded-xl border border-slate-800/90 bg-[#0b1324] p-4"
    >
      {/* Header & Layer Controls */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-white">
              River Basin Tactical Logistics Map
            </h2>
            <StatusBadge tone="cyan">Simulated Overlay</StatusBadge>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            3 Warehouses · 6 Fleet Units · 9 Affected Locations (click any marker to inspect)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowFloodOverlay((v) => !v)}
            className={`rounded-md border px-2.5 py-1 font-mono text-[11px] transition ${
              showFloodOverlay
                ? "border-blue-500/40 bg-blue-500/15 text-blue-200"
                : "border-slate-700 bg-slate-900/70 text-slate-400"
            }`}
          >
            Flood Zone
          </button>
          <button
            type="button"
            onClick={() => setShowRoutes((v) => !v)}
            className={`rounded-md border px-2.5 py-1 font-mono text-[11px] transition ${
              showRoutes
                ? "border-cyan-500/40 bg-cyan-500/15 text-cyan-200"
                : "border-slate-700 bg-slate-900/70 text-slate-400"
            }`}
          >
            Sim Routes
          </button>
          <button
            type="button"
            onClick={() => setShowVehicles((v) => !v)}
            className={`rounded-md border px-2.5 py-1 font-mono text-[11px] transition ${
              showVehicles
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                : "border-slate-700 bg-slate-900/70 text-slate-400"
            }`}
          >
            Vehicles (6)
          </button>
        </div>
      </div>

      {/* Explicit Non-Live Disclaimer */}
      <div className="mb-3">
        <SimulatedNoticeBanner
          tone="amber"
          title="Simulated Map Placeholder"
          detail="Coordinates, routes, and vehicle positions represent static River Basin Flood scenario fixtures. Live GPS vehicle tracking is not implemented."
        />
      </div>

      {/* SVG Tactical Map Canvas */}
      <div
        className={`relative overflow-hidden rounded-xl border border-slate-800 bg-[#050b16] ${
          tall ? "h-[500px]" : "h-[380px] sm:h-[420px]"
        }`}
      >
        <svg
          viewBox="0 0 1000 940"
          className="h-full w-full select-none"
          role="img"
          aria-label="Simulated River Basin Flood logistics map showing 3 warehouses, 6 vehicles, and 9 affected locations"
        >
          <defs>
            <pattern
              id="tactical-grid"
              width="100"
              height="100"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 100 0 L 0 0 0 100"
                fill="none"
                stroke="#1e293b"
                strokeWidth="1"
                strokeOpacity="0.55"
              />
              <path
                d="M 50 0 L 50 100 M 0 50 L 100 50"
                fill="none"
                stroke="#1e293b"
                strokeWidth="0.6"
                strokeOpacity="0.25"
                strokeDasharray="3 3"
              />
            </pattern>
            <linearGradient id="flood-basin" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.16" />
              <stop offset="50%" stopColor="#1d4ed8" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#0284c7" stopOpacity="0.14" />
            </linearGradient>
          </defs>

          {/* Base Grid */}
          <rect width="1000" height="940" fill="#050b16" aria-hidden="true" />
          <rect width="1000" height="940" fill="url(#tactical-grid)" aria-hidden="true" />

          {/* Sector Grid Labels */}
          <text x="24" y="34" fill="#475569" fontSize="16" fontFamily="monospace" aria-hidden="true">
            SECTOR N1–N4 · RIVER BASIN FLOOD GRID (SIM)
          </text>
          <text x="820" y="34" fill="#475569" fontSize="14" fontFamily="monospace" aria-hidden="true">
            SCALE 1:25,000
          </text>

          {/* Flood Inundation Zone & River Channel */}
          {showFloodOverlay && (
            <g aria-hidden="true">
              <path
                d="M 40 530 C 160 440, 290 480, 405 390 C 515 305, 625 460, 740 520 C 855 580, 920 675, 980 735 L 980 860 C 845 835, 740 785, 620 715 C 500 645, 385 655, 270 605 C 165 560, 95 620, 40 600 Z"
                fill="url(#flood-basin)"
                stroke="#38bdf8"
                strokeOpacity="0.32"
                strokeWidth="1.5"
                strokeDasharray="6 4"
              />
              {/* Main River Channel */}
              <path
                d="M 20 565 C 155 495, 290 525, 425 435 C 545 355, 630 500, 760 570 C 865 625, 930 715, 990 785"
                fill="none"
                stroke="#0ea5e9"
                strokeOpacity="0.45"
                strokeWidth="16"
                strokeLinecap="round"
              />
              <path
                d="M 20 565 C 155 495, 290 525, 425 435 C 545 355, 630 500, 760 570 C 865 625, 930 715, 990 785"
                fill="none"
                stroke="#38bdf8"
                strokeOpacity="0.65"
                strokeWidth="2.5"
                strokeDasharray="10 8"
              />
              <text
                x="445"
                y="495"
                fill="#38bdf8"
                fillOpacity="0.65"
                fontSize="13"
                fontFamily="monospace"
              >
                FLOOD CREST ZONE (+1.4m SIM)
              </text>
            </g>
          )}

          {/* Simulated Route Overlays */}
          {showRoutes &&
            SIMULATED_ROUTES.map((route) => {
              const points = route.waypoints.map((p) => `${p.x},${p.y}`).join(" ");
              const strokeColor =
                route.status === "verified_sim"
                  ? "#22d3ee"
                  : route.status === "blocked_sim"
                  ? "#ef4444"
                  : "#f59e0b";
              const dash =
                route.status === "blocked_sim" ? "5 7" : "10 6";
              return (
                <g key={route.id} aria-hidden="true">
                  <polyline
                    points={points}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={route.status === "blocked_sim" ? 2.5 : 3}
                    strokeDasharray={dash}
                    strokeOpacity={0.85}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {route.status === "blocked_sim" && route.waypoints[2] && (
                    <g transform={`translate(${route.waypoints[2].x}, ${route.waypoints[2].y})`}>
                      <circle r="11" fill="#450a0a" stroke="#ef4444" strokeWidth="2" />
                      <path
                        d="M -4 -4 L 4 4 M 4 -4 L -4 4"
                        stroke="#fca5a5"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </g>
                  )}
                </g>
              );
            })}

          {/* 9 Affected Locations */}
          {AFFECTED_LOCATIONS.map((loc) => {
            const isSelected =
              selected.kind === "location" && selected.id === loc.id;
            const fill =
              loc.urgency === "critical"
                ? "#ef4444"
                : loc.urgency === "high"
                ? "#f59e0b"
                : "#3b82f6";
            const ring =
              loc.urgency === "critical"
                ? "#fca5a5"
                : loc.urgency === "high"
                ? "#fcd34d"
                : "#93c5fd";

            return (
              <g
                key={loc.id}
                transform={`translate(${loc.coordinates.x}, ${loc.coordinates.y})`}
                onClick={() => setSelected({ kind: "location", id: loc.id })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelected({ kind: "location", id: loc.id });
                  }
                }}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                aria-label={`Affected location ${loc.code}: ${loc.name}, ${loc.urgency} urgency, ${loc.waterDepthCm} cm water depth`}
                className="cursor-pointer focus:outline-none focus-visible:outline-2 focus-visible:outline-cyan-400"
              >
                {loc.urgency === "critical" && (
                  <circle
                    r="22"
                    fill={fill}
                    fillOpacity="0.16"
                    stroke={fill}
                    strokeOpacity="0.45"
                    strokeWidth="1.5"
                  />
                )}
                {isSelected && (
                  <circle
                    r="18"
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="2"
                    strokeDasharray="4 3"
                  />
                )}
                <circle r="11" fill="#091326" stroke={ring} strokeWidth="2" />
                <circle r="5.5" fill={fill} />
                <rect
                  x="-34"
                  y="16"
                  width="68"
                  height="18"
                  rx="4"
                  fill="#071022"
                  fillOpacity="0.92"
                  stroke={fill}
                  strokeOpacity="0.45"
                  strokeWidth="1"
                />
                <text
                  x="0"
                  y="28"
                  textAnchor="middle"
                  fill="#e2e8f0"
                  fontSize="11"
                  fontFamily="monospace"
                  fontWeight="600"
                >
                  {loc.code}
                </text>
              </g>
            );
          })}

          {/* 3 Warehouses */}
          {WAREHOUSES.map((wh) => {
            const isSelected =
              selected.kind === "warehouse" && selected.id === wh.id;
            return (
              <g
                key={wh.id}
                transform={`translate(${wh.coordinates.x}, ${wh.coordinates.y})`}
                onClick={() => setSelected({ kind: "warehouse", id: wh.id })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelected({ kind: "warehouse", id: wh.id });
                  }
                }}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                aria-label={`Warehouse ${wh.code}: ${wh.name}, ${wh.totalUnitsAvailable} units available`}
                className="cursor-pointer focus:outline-none focus-visible:outline-2 focus-visible:outline-cyan-400"
              >
                {isSelected && (
                  <rect
                    x="-22"
                    y="-22"
                    width="44"
                    height="44"
                    rx="8"
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="2"
                    strokeDasharray="4 3"
                  />
                )}
                <rect
                  x="-15"
                  y="-15"
                  width="30"
                  height="30"
                  rx="6"
                  fill="#0f294a"
                  stroke="#38bdf8"
                  strokeWidth="2.2"
                />
                <path
                  d="M -7 2 L 0 -5 L 7 2 V 7 H -7 Z"
                  fill="#22d3ee"
                  fillOpacity="0.85"
                />
                <rect
                  x="-35"
                  y="20"
                  width="70"
                  height="19"
                  rx="4"
                  fill="#0b1f3b"
                  stroke="#38bdf8"
                  strokeOpacity="0.6"
                  strokeWidth="1"
                />
                <text
                  x="0"
                  y="33"
                  textAnchor="middle"
                  fill="#bae6fd"
                  fontSize="11"
                  fontFamily="monospace"
                  fontWeight="700"
                >
                  {wh.code}
                </text>
              </g>
            );
          })}

          {/* 6 Vehicles */}
          {showVehicles &&
            FLEET_VEHICLES.map((veh) => {
              const isSelected =
                selected.kind === "vehicle" && selected.id === veh.id;
              const badgeColor =
                veh.status === "available"
                  ? "#10b981"
                  : veh.status === "en_route_sim"
                  ? "#22d3ee"
                  : veh.status === "staging"
                  ? "#f59e0b"
                  : "#64748b";
              return (
                <g
                  key={veh.id}
                  transform={`translate(${veh.coordinates.x}, ${veh.coordinates.y})`}
                  onClick={() => setSelected({ kind: "vehicle", id: veh.id })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelected({ kind: "vehicle", id: veh.id });
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-label={`Vehicle ${veh.callsign}: ${veh.type}, status ${veh.status.replace("_", " ")}`}
                  className="cursor-pointer focus:outline-none focus-visible:outline-2 focus-visible:outline-cyan-400"
                >
                  {isSelected && (
                    <circle
                      r="17"
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth="2"
                      strokeDasharray="3 3"
                    />
                  )}
                  <polygon
                    points="0,-11 11,0 0,11 -11,0"
                    fill="#081326"
                    stroke={badgeColor}
                    strokeWidth="2.2"
                  />
                  <circle r="3.5" fill={badgeColor} />
                  <rect
                    x="-37"
                    y="-29"
                    width="74"
                    height="15"
                    rx="3"
                    fill="#071022"
                    fillOpacity="0.92"
                    stroke={badgeColor}
                    strokeOpacity="0.55"
                    strokeWidth="1"
                  />
                  <text
                    x="0"
                    y="-19"
                    textAnchor="middle"
                    fill="#f1f5f9"
                    fontSize="9.5"
                    fontFamily="monospace"
                    fontWeight="600"
                  >
                    {veh.callsign}
                  </text>
                </g>
              );
            })}
        </svg>

        {/* Bottom-right overlay badge inside canvas */}
        <div className="pointer-events-none absolute bottom-2.5 right-2.5 rounded-md border border-slate-700/80 bg-[#060c18]/90 px-2.5 py-1 font-mono text-[10px] text-slate-400">
          NON-LIVE SCHEMATIC · 3 WH / 6 VEH / 9 LOC
        </div>
      </div>

      {/* Legend */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-slate-800/80 bg-[#081020] px-3 py-2 text-[11px] text-slate-300">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-xs border border-cyan-400 bg-blue-950" />
          Warehouse (3)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rotate-45 border border-emerald-400 bg-slate-900" />
          Vehicle Unit (6)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-red-500" />
          Critical Zone
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-400" />
          High Urgency
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-blue-500" />
          Moderate Urgency
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-cyan-400" />
          Verified Sim Route
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-5 border-t-2 border-dotted border-red-500" />
          Blocked Corridor
        </span>
      </div>

      {/* Selected Entity Inspector */}
      <div className="mt-2.5">{renderInspector()}</div>
    </section>
  );
}
