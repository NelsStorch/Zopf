import { afterEach, describe, expect, it, vi } from 'vitest';
import { balancedClusters, haversine, osrmMatrix, osrmPath, pathLength, sequence, straightLine, type Stop } from './routing.js';

/** A grid of stops around a made-up village; the coordinates only need to be plausible. */
function grid(n: number, base = { lat: 47.4, lng: 8.7 }, step = 0.002): Stop[] {
  const stops: Stop[] = [];
  for (let i = 0; i < n; i++)
    stops.push({ id: i + 1, lat: base.lat + (i % 10) * step, lng: base.lng + Math.floor(i / 10) * step, weight: 1 });
  return stops;
}

describe('haversine', () => {
  it('measures about 111 km per degree of latitude', () => {
    expect(haversine({ lat: 47, lng: 8 }, { lat: 48, lng: 8 })).toBeGreaterThan(111_000);
    expect(haversine({ lat: 47, lng: 8 }, { lat: 48, lng: 8 })).toBeLessThan(111_400);
  });
});

describe('balancedClusters', () => {
  it('splits two distant villages apart', () => {
    const a = grid(20, { lat: 47.4, lng: 8.7 });
    const b = grid(20, { lat: 47.5, lng: 8.9 }).map((s) => ({ ...s, id: s.id + 100 }));
    const groups = balancedClusters([...a, ...b], 2);
    const ga = new Set(groups.slice(0, 20));
    const gb = new Set(groups.slice(20));
    expect(ga.size).toBe(1);
    expect(gb.size).toBe(1);
    expect([...ga][0]).not.toBe([...gb][0]);
  });

  it('keeps the pieces per group close to equal', () => {
    const stops = grid(60).map((s, i) => ({ ...s, weight: 1 + (i % 4) }));
    const groups = balancedClusters(stops, 4);
    const load = [0, 0, 0, 0];
    stops.forEach((s, i) => {
      load[groups[i]] += s.weight;
    });
    const total = load.reduce((a, b) => a + b, 0);
    for (const l of load) expect(l).toBeLessThanOrEqual((total / 4) * 1.2);
  });

  it('is deterministic and copes with more groups than stops', () => {
    const stops = grid(30);
    expect(balancedClusters(stops, 3)).toEqual(balancedClusters(stops, 3));
    expect(balancedClusters(grid(2), 5)).toHaveLength(2);
    expect(balancedClusters([], 3)).toEqual([]);
  });
});

describe('sequence', () => {
  it('visits every stop once and walks a line in order', () => {
    const start = { lat: 47.4, lng: 8.7 };
    const line = [5, 1, 4, 2, 3].map((k) => ({ lat: 47.4 + k * 0.001, lng: 8.7 }));
    const order = sequence(line.length, straightLine(start, line));
    expect(order.map((i) => line[i].lat)).toEqual([...line.map((p) => p.lat)].sort((a, b) => a - b));
  });

  it('is never longer than nearest neighbour alone (2-opt only improves)', () => {
    const start = { lat: 47.4, lng: 8.7 };
    const stops = grid(40);
    const dist = straightLine(start, stops);
    const order = sequence(stops.length, dist);
    expect(new Set(order).size).toBe(40);
    const visited = [0, ...order.map((i) => i + 1)];
    const inInputOrder = [0, ...stops.map((_, i) => i + 1)];
    expect(pathLength(visited, dist)).toBeLessThanOrEqual(pathLength(inInputOrder, dist));
  });
});

describe('sequence on real roads', () => {
  // Start, A, B, C, D, end as measured in a village: A and C are 220 m apart, but only a footpath joins them.
  const foot = [
    [0, 306, 282, 602, 391, 1193],
    [306, 0, 395, 296, 434, 1159],
    [282, 395, 0, 566, 129, 979],
    [602, 296, 566, 0, 532, 1258],
    [391, 434, 129, 532, 0, 944],
    [1193, 1159, 979, 1258, 944, 0],
  ];
  const car = [
    [0, 43, 23, 86, 62, 103],
    [55, 0, 54, 117, 93, 134],
    [23, 53, 0, 63, 40, 80],
    [91, 121, 68, 0, 93, 134],
    [52, 82, 29, 88, 0, 98],
    [108, 137, 84, 144, 102, 0],
  ];

  it('takes the footpath on foot and stays on the road by car', () => {
    expect(sequence(5, (a, b) => foot[a][b])).toEqual([0, 2, 1, 3, 4]);
    // By car the last stop comes when it is cheapest; no order may be faster.
    const all = (left: number[]): number[][] =>
      left.length ? left.flatMap((x) => all(left.filter((y) => y !== x)).map((r) => [x, ...r])) : [[]];
    const time = (order: number[]) => pathLength([0, ...order.map((i) => i + 1)], (a, b) => car[a][b]);
    expect(time(sequence(5, (a, b) => car[a][b]))).toBe(Math.min(...all([0, 1, 2, 3, 4]).map(time)));
  });

  it('finds the shortest order of small routes, also with one-way streets', () => {
    let seed = 11;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const all = (left: number[]): number[][] =>
      left.length ? left.flatMap((x) => all(left.filter((y) => y !== x)).map((r) => [x, ...r])) : [[]];
    const orders = all([1, 2, 3, 4, 5, 6, 7]);
    for (let i = 0; i < 10; i++) {
      const p = Array.from({ length: 8 }, () => ({ lat: 47.4 + rnd() * 0.01, lng: 8.7 + rnd() * 0.01 }));
      const factor = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => 1 + rnd()));
      const dist = (a: number, b: number) => haversine(p[a], p[b]) * factor[a][b];
      const shortest = Math.min(...orders.map((o) => pathLength([0, ...o], dist)));
      const found = pathLength([0, ...sequence(7, dist).map((x) => x + 1)], dist);
      expect(found).toBeCloseTo(shortest, 3);
    }
  });

  it('stays quick and repeatable with 300 stops', () => {
    const stops = grid(300);
    const dist = straightLine({ lat: 47.4, lng: 8.7 }, stops);
    const begin = performance.now();
    const order = sequence(300, dist);
    expect(performance.now() - begin).toBeLessThan(3000);
    expect(new Set(order).size).toBe(300);
    expect(sequence(300, dist)).toEqual(order);
  });
});

describe('osrmPath', () => {
  afterEach(() => vi.unstubAllGlobals());
  const points = [
    { lat: 47.4, lng: 8.7 },
    { lat: 47.41, lng: 8.71 },
  ];
  const answer = (distance: number) => ({
    code: 'Ok',
    routes: [
      {
        distance: 1500,
        geometry: {
          coordinates: [
            [8.7, 47.4],
            [8.705, 47.4],
            [8.71, 47.41],
          ],
        },
      },
    ],
    waypoints: [{ distance: 3 }, { distance }],
  });

  it('gives the way as lat/lng, and null outside the map area or without an answer', async () => {
    const fetchMock = vi.fn(async (_url: string) => new Response(JSON.stringify(answer(5))));
    vi.stubGlobal('fetch', fetchMock);
    expect(await osrmPath('http://osrm:5001/', points, 'CAR')).toEqual({
      meters: 1500,
      line: [
        [47.4, 8.7],
        [47.4, 8.705],
        [47.41, 8.71],
      ],
    });
    expect(fetchMock.mock.calls[0][0]).toContain('http://osrm:5001/route/v1/driving/8.700000,47.400000;8.710000,47.410000?');
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(answer(900))));
    expect(await osrmPath('http://osrm:5001', points, 'CAR')).toBeNull();
    vi.stubGlobal('fetch', async () => Promise.reject(new Error('down')));
    expect(await osrmPath('http://osrm:5001', points, 'FOOT')).toBeNull();
  });
});

describe('sequence with one-way streets', () => {
  it('counts the way back when it turns a section around', () => {
    // Cheap clockwise (0-1-2-3-4), expensive the other way.
    const dist = (a: number, b: number) => (a === b ? 0 : b > a ? (b - a) * 10 : (a - b) * 100);
    expect(sequence(4, dist)).toEqual([0, 1, 2, 3]);
  });

  it('never ends up longer than nearest neighbour alone', () => {
    let seed = 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const m = Array.from({ length: 13 }, () => Array.from({ length: 13 }, () => 10 + rnd() * 500));
    const dist = (a: number, b: number) => (a === b ? 0 : m[a][b]);
    const greedy = [0];
    while (greedy.length < 13) {
      const last = greedy[greedy.length - 1];
      const left = m.map((_, i) => i).filter((i) => !greedy.includes(i));
      greedy.push(left.reduce((x, y) => (dist(last, y) < dist(last, x) ? y : x)));
    }
    const path = [0, ...sequence(12, dist).map((i) => i + 1)];
    expect(new Set(path).size).toBe(13);
    expect(pathLength(path, dist)).toBeLessThanOrEqual(pathLength(greedy, dist));
  });
});

describe('osrmMatrix', () => {
  afterEach(() => vi.unstubAllGlobals());
  const start = { lat: 47.4, lng: 8.7 };
  const stops = [{ lat: 47.401, lng: 8.7 }];
  const answer = (body: object) => {
    const fetchMock = vi.fn(async (_url: string) => new Response(JSON.stringify(body)));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  };

  it('asks for metres on foot and seconds by car', async () => {
    const near = [{ distance: 5 }, { distance: 8 }];
    const foot = answer({
      code: 'Ok',
      distances: [
        [0, 150],
        [150, 0],
      ],
      sources: near,
    });
    expect((await osrmMatrix('http://osrm:5000/', start, stops))?.(0, 1)).toBe(150);
    expect(foot.mock.calls[0][0]).toMatch(/^http:\/\/osrm:5000\/table\/v1\/foot\/8\.700000,47\.400000;.*annotations=distance$/);
    const car = answer({
      code: 'Ok',
      durations: [
        [0, 30],
        [45, 0],
      ],
      sources: near,
    });
    const dist = await osrmMatrix('http://osrm:5001', start, stops, 'CAR');
    expect([dist?.(0, 1), dist?.(1, 0)]).toEqual([30, 45]);
    expect(car.mock.calls[0][0]).toMatch(/\/table\/v1\/driving\/.*annotations=duration$/);
  });

  it('gives up when a point lies outside the map area or the server fails', async () => {
    answer({
      code: 'Ok',
      distances: [
        [0, 1],
        [1, 0],
      ],
      sources: [{ distance: 5 }, { distance: 4000 }],
    });
    expect(await osrmMatrix('http://osrm:5000', start, stops)).toBeNull();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 500 }))
    );
    expect(await osrmMatrix('http://osrm:5000', start, stops)).toBeNull();
  });
});
