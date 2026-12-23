import http from 'http';
import type { AddressInfo } from 'net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { prisma } from './prisma.js';
import { adminPlanningRoutes } from '../routes/admin-planning.js';
import { resetDb } from '../../test/db.js';
import { confirmedOrders } from '../../test/fixtures.js';

/** Stand-in for OSRM: on foot the stops lie from south to north, by car the way round is the other. */
let osrm: http.Server;
let app: FastifyInstance;
const asked: string[] = [];

beforeAll(async () => {
  osrm = http.createServer((req, res) => {
    const url = req.url ?? '';
    if (url.startsWith('/route/')) {
      const coordinates = url
        .split('?')[0]
        .split('/')
        .pop()!
        .split(';')
        .map((c) => c.split(',').map(Number));
      res.end(JSON.stringify({ code: 'Ok', routes: [{ distance: 4321, geometry: { coordinates } }], waypoints: [] }));
      return;
    }
    asked.push(url);
    const lats = url
      .split('?')[0]
      .split('/')
      .pop()!
      .split(';')
      .map((c) => Number(c.split(',')[1]));
    const n = lats.length;
    const car = url.includes('/driving/');
    // Position on a line: the start (southernmost) at 0, the stops by latitude, by car from the north.
    const rank = (i: number) => lats.filter((l) => l < lats[i]).length;
    const at = (i: number) => (i === 0 ? 0 : car ? n - rank(i) : rank(i));
    const matrix = Array.from({ length: n }, (_, a) => Array.from({ length: n }, (_, b) => Math.abs(at(a) - at(b)) * 100));
    res.end(JSON.stringify({ code: 'Ok', [car ? 'durations' : 'distances']: matrix, sources: Array(n).fill({ distance: 1 }) }));
  });
  await new Promise<void>((done) => osrm.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${(osrm.address() as AddressInfo).port}`;
  vi.stubEnv('OSRM_URL', url);
  vi.stubEnv('OSRM_CAR_URL', url);
  app = fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.decorateRequest('auth', { getter: () => ({ id: null }) } as never);
  app.decorate('authenticate', async () => {});
  await app.register(adminPlanningRoutes);
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await app.close();
  osrm.close();
});
beforeEach(async () => {
  await resetDb();
  asked.length = 0;
});

const order = async (routeId: number) =>
  (await prisma.order.findMany({ where: { routeId }, orderBy: { routeSeq: 'asc' } })).map((o) => o.number);

describe('way of travelling', () => {
  it('is on foot by default and orders the stops anew when it changes', async () => {
    const { route, campaign, orders } = await confirmedOrders(4);
    for (const [i, o] of orders.entries()) await prisma.order.update({ where: { id: o.id }, data: { lat: 47.4 + i / 1000, lng: 8.7 } });
    const depot = await prisma.depot.create({
      data: {
        campaignId: campaign.id,
        name: 'Start',
        street: 'Musterweg',
        houseNumber: '1',
        zip: '8000',
        city: 'Musterstadt',
        lat: 47.399,
        lng: 8.7,
      },
    });
    expect(route.travelMode).toBe('FOOT');
    const base = { name: 'Route 1', color: '#003d8f', leaders: null, depotId: depot.id };
    const put = (payload: object) => app.inject({ method: 'PUT', url: `/routes/${route.id}`, payload });

    const car = await put({ ...base, travelMode: 'CAR' });
    expect(car.statusCode).toBe(200);
    expect(car.json().routes[0].travelMode).toBe('CAR');
    expect(car.json().roadDistances).toEqual({ FOOT: true, CAR: true });
    // The way along the roads, from the start point through the stops in order.
    expect(car.json().routes[0]).toMatchObject({ lengthMeters: 4321 });
    expect(car.json().routes[0].path[0]).toEqual([47.399, 8.7]);
    expect(car.json().routes[0].path).toHaveLength(5);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain('/driving/');
    expect(await order(route.id)).toEqual([4, 3, 2, 1]);

    // Saving something else keeps mode and order, and asks nobody.
    await put({ ...base, name: 'Anders' });
    expect(await prisma.route.findUniqueOrThrow({ where: { id: route.id } })).toMatchObject({ name: 'Anders', travelMode: 'CAR' });
    expect(asked).toHaveLength(1);

    await put({ ...base, travelMode: 'FOOT' });
    expect(asked[1]).toContain('/foot/');
    expect(await order(route.id)).toEqual([1, 2, 3, 4]);
  });
});
