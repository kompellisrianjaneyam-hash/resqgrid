import type { RouteSegmentRef } from "@/lib/verifier";

export interface ShortestRouteResult {
  segmentIds: string[];
  segments: RouteSegmentRef[];
  totalDistanceKm: number;
  totalDurationMinutes: number;
}

/**
 * Lightweight Dijkstra shortest-path router over authoritative route segments.
 * Excludes closed segments and respects vehicle flood-fording constraints.
 */
export function findShortestOpenRoute(
  fromNodeId: string,
  toNodeId: string,
  routeSegments: RouteSegmentRef[],
  vehicleFloodCapable: boolean
): ShortestRouteResult | null {
  if (fromNodeId === toNodeId) {
    return null;
  }

  // Build adjacency list from open, vehicle-compatible segments only
  const adjacency = new Map<string, RouteSegmentRef[]>();
  for (const seg of routeSegments) {
    if (seg.isClosed) continue;
    if (seg.requiresFloodCapable && !vehicleFloodCapable) continue;
    const list = adjacency.get(seg.fromNodeId) ?? [];
    list.push(seg);
    adjacency.set(seg.fromNodeId, list);
  }

  const distMin = new Map<string, number>([[fromNodeId, 0]]);
  const distKm = new Map<string, number>([[fromNodeId, 0]]);
  const prevSegment = new Map<string, RouteSegmentRef>();
  const visited = new Set<string>();
  const queue = new Set<string>([fromNodeId]);

  while (queue.size > 0) {
    // Select unvisited node with smallest (estimatedMinutes, distanceKm, nodeId)
    let current: string | null = null;
    let bestMin = Infinity;
    let bestKm = Infinity;

    for (const node of queue) {
      const m = distMin.get(node) ?? Infinity;
      const k = distKm.get(node) ?? Infinity;
      if (
        m < bestMin ||
        (m === bestMin && k < bestKm) ||
        (m === bestMin && k === bestKm && current !== null && node < current)
      ) {
        current = node;
        bestMin = m;
        bestKm = k;
      }
    }

    if (current === null) break;
    queue.delete(current);
    visited.add(current);

    if (current === toNodeId) break;

    const outgoing = adjacency.get(current) ?? [];
    // Sort deterministically by segment id
    const sortedOutgoing = [...outgoing].sort((a, b) => a.id.localeCompare(b.id));

    for (const seg of sortedOutgoing) {
      if (visited.has(seg.toNodeId)) continue;
      const candMin = bestMin + seg.estimatedMinutes;
      const candKm = bestKm + seg.distanceKm;
      const existingMin = distMin.get(seg.toNodeId) ?? Infinity;
      const existingKm = distKm.get(seg.toNodeId) ?? Infinity;

      if (
        candMin < existingMin ||
        (candMin === existingMin && candKm < existingKm)
      ) {
        distMin.set(seg.toNodeId, candMin);
        distKm.set(seg.toNodeId, candKm);
        prevSegment.set(seg.toNodeId, seg);
        queue.add(seg.toNodeId);
      }
    }
  }

  if (!prevSegment.has(toNodeId)) {
    return null;
  }

  const segments: RouteSegmentRef[] = [];
  let cursor = toNodeId;
  while (cursor !== fromNodeId) {
    const seg = prevSegment.get(cursor);
    if (!seg) return null;
    segments.unshift(seg);
    cursor = seg.fromNodeId;
  }

  return {
    segmentIds: segments.map((s) => s.id),
    segments,
    totalDistanceKm: Number(
      segments.reduce((sum, s) => sum + s.distanceKm, 0).toFixed(2)
    ),
    totalDurationMinutes: segments.reduce((sum, s) => sum + s.estimatedMinutes, 0),
  };
}
