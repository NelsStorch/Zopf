/**
 * Route planning without paid services.
 *
 * 1. cluster: balanced k-means on the map. Each group gets about the same number
 *    of pieces (not stops), so no team carries twice as many crates.
 * 2. sequence: per route, nearest neighbour from the start point, improved by
 *    turning sections around and moving stops, with several fresh tries. The
 *    route is open (it does not return to the start).
 *
 * Distances are straight lines (haversine) unless a matrix is given, e.g. from an
 * own OSRM server (see osrmMatrix). That one may differ per direction (one-way
 * streets).
 */

import type { TravelMode } from '@zopf/shared';

export interface Point {
  lat: number;
  lng: number;
}

export interface Stop extends Point {
  id: number;
  /** Pieces to deliver; the balance is about these. */
  weight: number;
}

/** Metres between two points on the earth. */
export function haversine(a: Point, b: Point): number {
  const r = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

/** Small deterministic random generator, so the same input gives the same plan. */
function random(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4_294_967_296;
  };
}

const centroid = (points: Point[]): Point => ({
  lat: points.reduce((s, p) => s + p.lat, 0) / points.length,
  lng: points.reduce((s, p) => s + p.lng, 0) / points.length,
});

/**
 * Splits the stops into k compact groups of about equal weight. Returns the
 * group index per stop (same order as the input). Groups may stay empty when
 * there are fewer stops than groups.
 *
 * Assignment respects a capacity of total/k * (1 + slack): stops are placed in
 * order of how much they prefer their nearest centre over the next one, so the
 * stops with a clear home go first and the border cases fill up the rest.
 */
export function balancedClusters(stops: Stop[], k: number, slack = 0.15, iterations = 30): number[] {
  if (stops.length === 0 || k <= 0) return [];
  if (k === 1) return stops.map(() => 0);
  const rnd = random(stops.length * 7919 + k);

  // k-means++ start: spread the centres out.
  const centres: Point[] = [stops[Math.floor(rnd() * stops.length)]];
  while (centres.length < Math.min(k, stops.length)) {
    const d2 = stops.map((s) => Math.min(...centres.map((c) => haversine(s, c))) ** 2);
    const sum = d2.reduce((a, b) => a + b, 0);
    let pick = rnd() * sum;
    let index = 0;
    while (index < d2.length - 1 && pick > d2[index]) pick -= d2[index++];
    centres.push(stops[index]);
  }
  while (centres.length < k) centres.push(centres[0]);

  const total = stops.reduce((s, p) => s + Math.max(1, p.weight), 0);
  const capacity = (total / k) * (1 + slack);
  let assignment: number[] = stops.map(() => 0);

  for (let iter = 0; iter < iterations; iter++) {
    const distances = stops.map((s) => centres.map((c) => haversine(s, c)));
    const order = stops
      .map((_, i) => {
        const sorted = [...distances[i]].sort((a, b) => a - b);
        return { i, regret: (sorted[1] ?? sorted[0]) - sorted[0] };
      })
      .sort((a, b) => b.regret - a.regret);
    const load = new Array(k).fill(0);
    const next = new Array<number>(stops.length);
    for (const { i } of order) {
      const weight = Math.max(1, stops[i].weight);
      const choices = distances[i].map((d, g) => ({ g, d })).sort((a, b) => a.d - b.d);
      // The nearest group with room; if all are full, the least loaded one.
      const choice = choices.find((c) => load[c.g] + weight <= capacity) ?? choices.reduce((a, b) => (load[a.g] <= load[b.g] ? a : b));
      next[i] = choice.g;
      load[choice.g] += weight;
    }
    const changed = next.some((g, i) => g !== assignment[i]);
    assignment = next;
    for (let g = 0; g < k; g++) {
      const members = stops.filter((_, i) => assignment[i] === g);
      if (members.length) centres[g] = centroid(members);
    }
    if (!changed && iter > 0) break;
  }
  return assignment;
}

/** Distance between two indices: 0 is the start, 1..n the stops. */
export type Distance = (a: number, b: number) => number;

export function straightLine(start: Point, stops: Point[]): Distance {
  const all = [start, ...stops];
  return (a, b) => haversine(all[a], all[b]);
}

const pathLength = (path: number[], dist: Distance) => path.reduce((s, v, i) => (i === 0 ? s : s + dist(path[i - 1], v)), 0);

/**
 * Shortens an open path in place (index 0, the start, stays first) until neither
 * turning a section around (2-opt) nor moving up to three neighbouring stops to
 * another place (or-opt) helps. Turning around also changes a section's own length
 * when the way back differs (one-way streets), so running sums are kept in both
 * directions.
 */
function improve(path: number[], dist: Distance) {
  const n = path.length;
  const forth = new Array<number>(n).fill(0);
  const back = new Array<number>(n).fill(0);
  const measure = () => {
    for (let i = 1; i < n; i++) {
      forth[i] = forth[i - 1] + dist(path[i - 1], path[i]);
      back[i] = back[i - 1] + dist(path[i], path[i - 1]);
    }
  };
  /** Way between two positions; the path is open, so there is none after its end. */
  const hop = (a: number, b: number) => (b < n ? dist(path[a], path[b]) : 0);
  measure();
  let improved = true;
  for (let round = 0; improved && round < 100; round++) {
    improved = false;
    for (let i = 1; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        const before = hop(i - 1, i) + forth[j] - forth[i] + hop(j, j + 1);
        const after = hop(i - 1, j) + back[j] - back[i] + hop(i, j + 1);
        if (after + 1e-6 < before) {
          path.splice(i, j - i + 1, ...path.slice(i, j + 1).reverse());
          measure();
          improved = true;
        }
      }
    }
    for (let size = 1; size <= 3; size++) {
      for (let i = 1; i + size <= n; i++) {
        const j = i + size - 1;
        const gap = hop(i - 1, j + 1);
        const saved = hop(i - 1, i) + hop(j, j + 1) - gap;
        const turn = back[j] - back[i] - (forth[j] - forth[i]);
        // Best new place: after position k, outside the section.
        let best = -1e-6;
        let to = -1;
        let turned = false;
        for (let k = 0; k < n; k++) {
          if (k >= i - 1 && k <= j) continue;
          const open = hop(k, k + 1);
          const straight = hop(k, i) + (k + 1 < n ? dist(path[j], path[k + 1]) : 0) - open - saved;
          const around = hop(k, j) + (k + 1 < n ? dist(path[i], path[k + 1]) : 0) - open - saved + turn;
          if (Math.min(straight, around) < best) {
            best = Math.min(straight, around);
            to = k;
            turned = around < straight;
          }
        }
        if (to < 0) continue;
        const section = path.splice(i, size);
        path.splice(to > j ? to - size + 1 : to + 1, 0, ...(turned ? section.reverse() : section));
        measure();
        improved = true;
      }
    }
  }
}

/**
 * Order of visit for one route: indices 0..n-1 into `stops`. Starts at index 0
 * of the distance function (the start point), goes to the nearest stop next, then
 * improves that. As this can get stuck in a detour, the best order is shaken up
 * (three sections swapped) and improved again a number of times. The same input
 * always gives the same order.
 */
export function sequence(count: number, distance: Distance): number[] {
  if (count <= 1) return count === 1 ? [0] : [];
  // Asked for over and over, so work it out once.
  const size = count + 1;
  const table = Float64Array.from({ length: size * size }, (_, i) => distance(Math.floor(i / size), i % size));
  const dist: Distance = (a, b) => table[a * size + b];
  const left = new Set(Array.from({ length: count }, (_, i) => i + 1));
  let path = [0];
  while (left.size) {
    const last = path[path.length - 1];
    let best = -1;
    for (const c of left) if (best < 0 || dist(last, c) < dist(last, best)) best = c;
    path.push(best);
    left.delete(best);
  }
  improve(path, dist);
  let length = pathLength(path, dist);
  const rnd = random(count * 7919);
  // Large routes take longer per try, so they get fewer.
  const tries = count < 4 ? 0 : Math.max(5, Math.min(300, Math.floor(400_000 / count ** 2)));
  for (let i = 0; i < tries; i++) {
    const [a, b, c] = [0, 0, 0].map(() => 1 + Math.floor(rnd() * size)).sort((x, y) => x - y);
    const next = [...path.slice(0, a), ...path.slice(b, c), ...path.slice(a, b), ...path.slice(c)];
    improve(next, dist);
    const nextLength = pathLength(next, dist);
    if (nextLength + 1e-6 < length) {
      path = next;
      length = nextLength;
    }
  }
  return path.slice(1).map((p) => p - 1);
}

export { pathLength };

const PROFILE = { FOOT: 'foot', CAR: 'driving' } as const;

/** Further than this from the nearest known road: outside the server's map area. */
const MAX_SNAP_METERS = 500;

/**
 * Real ways from an own OSRM server, for the order within a route: metres on foot,
 * seconds by car (so a fast road beats a short cut through the quarter). Returns
 * null on any problem, also when a point lies outside the server's map area; the
 * caller then uses straight lines.
 */
export async function osrmMatrix(baseUrl: string, start: Point, stops: Point[], mode: TravelMode = 'FOOT'): Promise<Distance | null> {
  if (stops.length === 0 || stops.length > 300) return null;
  const coords = [start, ...stops].map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
  const annotation = mode === 'CAR' ? 'duration' : 'distance';
  try {
    const res = await fetch(`${baseUrl.replace(/\/+$/, '')}/table/v1/${PROFILE[mode]}/${coords}?annotations=${annotation}`, {
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as {
      code?: string;
      distances?: (number | null)[][];
      durations?: (number | null)[][];
      sources?: ({ distance?: number } | null)[];
    };
    const m = mode === 'CAR' ? body.durations : body.distances;
    if (body.code !== 'Ok' || !m) return null;
    if (body.sources?.some((s) => (s?.distance ?? 0) > MAX_SNAP_METERS)) return null;
    // No way between two points: straight line, by car at a walking pace so it comes last.
    const line = straightLine(start, stops);
    return (a, b) => m[a]?.[b] ?? line(a, b);
  } catch {
    return null;
  }
}

/** The way along roads and paths through the points in this order, for the map; null like osrmMatrix. */
export async function osrmPath(
  baseUrl: string,
  points: Point[],
  mode: TravelMode
): Promise<{ meters: number; line: [number, number][] } | null> {
  if (points.length < 2 || points.length > 301) return null;
  const coords = points.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
  try {
    // Turning round at a stop is fine, as in the matrix.
    const res = await fetch(
      `${baseUrl.replace(/\/+$/, '')}/route/v1/${PROFILE[mode]}/${coords}?overview=full&geometries=geojson&continue_straight=false`,
      { signal: AbortSignal.timeout(3_000) }
    );
    if (!res.ok) return null;
    const body = (await res.json()) as {
      code?: string;
      routes?: { distance: number; geometry: { coordinates: [number, number][] } }[];
      waypoints?: { distance?: number }[];
    };
    const route = body.routes?.[0];
    if (body.code !== 'Ok' || !route || body.waypoints?.some((w) => (w.distance ?? 0) > MAX_SNAP_METERS)) return null;
    return { meters: route.distance, line: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]) };
  } catch {
    return null;
  }
}

/** Distinct colours for routes, readable as pins and as text. */
export const ROUTE_COLORS = [
  '#2563eb',
  '#dc2626',
  '#16a34a',
  '#d97706',
  '#9333ea',
  '#0891b2',
  '#db2777',
  '#65a30d',
  '#7c3aed',
  '#ea580c',
  '#0d9488',
  '#4f46e5',
];
