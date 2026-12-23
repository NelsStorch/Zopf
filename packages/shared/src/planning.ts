import { z } from 'zod';

const HEX = /^#[0-9a-fA-F]{6}$/;

/** How a delivery team moves. One-way streets and motorways only matter by car. */
export const TRAVEL_MODES = ['FOOT', 'CAR'] as const;
export type TravelMode = (typeof TRAVEL_MODES)[number];

export const AutoPlanSchema = z.object({
  /** How many routes (delivery teams). */
  count: z.number().int().min(1).max(40),
  /** Start points to use; each route starts at the nearest of these. */
  depotIds: z.array(z.number().int().positive()).min(1).max(20),
});
export type AutoPlanInput = z.infer<typeof AutoPlanSchema>;

export const RouteInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  color: z.string().regex(HEX),
  leaders: z
    .string()
    .trim()
    .max(200)
    .nullish()
    .transform((v) => (v ? v : null)),
  depotId: z.number().int().positive().nullable(),
  /** Left out = unchanged. A change puts the stops in order again. */
  travelMode: z.enum(TRAVEL_MODES).optional(),
});
export type RouteInput = z.infer<typeof RouteInputSchema>;

export const AssignRouteSchema = z.object({ routeId: z.number().int().positive().nullable() });
export const SetLocationSchema = z.object({ lat: z.number().min(45.5).max(48), lng: z.number().min(5.8).max(10.6) });
export const RouteSequenceSchema = z.object({ orderIds: z.array(z.number().int().positive()).max(1000) });

export interface PlanningStop {
  orderId: number;
  number: string | null;
  customerName: string;
  address: string;
  lat: number | null;
  lng: number | null;
  addressManual: boolean;
  pieces: number;
  items: string;
  notes: string | null;
  /** Amount still to collect at the door (cash/TWINT, or an unpaid QR invoice on delivery day). */
  openRappen: number;
  routeId: number | null;
  routeSeq: number | null;
  deliveryStatus: DeliveryStatus;
}

export const DELIVERY_STATUSES = ['PENDING', 'DELIVERED', 'NOT_HOME'] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

/**
 * One change from the delivery view. The phone gives each change its own id, so
 * a change sent twice (offline queue, flaky network) counts once; when two phones
 * change the same thing, the later one (by the phone's clock) wins.
 */
export const DeliveryEventSchema = z.discriminatedUnion('field', [
  z.object({
    clientEventId: z.uuid(),
    orderId: z.number().int().positive(),
    clientCreatedAt: z.iso.datetime(),
    field: z.literal('delivery'),
    value: z.enum(DELIVERY_STATUSES),
  }),
  z.object({
    clientEventId: z.uuid(),
    orderId: z.number().int().positive(),
    clientCreatedAt: z.iso.datetime(),
    field: z.literal('payment'),
    value: z.enum(['CASH', 'TWINT', 'OPEN']),
  }),
  z.object({
    clientEventId: z.uuid(),
    orderId: z.number().int().positive(),
    clientCreatedAt: z.iso.datetime(),
    field: z.literal('note'),
    value: z.string().trim().max(500),
  }),
]);
export type DeliveryEvent = z.infer<typeof DeliveryEventSchema>;
export const DeliveryEventsSchema = z.object({ events: z.array(DeliveryEventSchema).min(1).max(200) });

export interface PlanningRoute {
  id: number;
  name: string;
  color: string;
  leaders: string | null;
  depotId: number | null;
  travelMode: TravelMode;
  released: boolean;
  /** Secret link for the delivery team (admin only), null until handed over. */
  link: string | null;
  stops: number;
  pieces: number;
  openRappen: number;
  /** Length of the route from its start point, in metres: along `path`, or straight lines without one. */
  lengthMeters: number;
  /** The way along roads and paths as [lat, lng], null without a road network. */
  path: [number, number][] | null;
  /** Progress on delivery day. */
  delivered: number;
  notHome: number;
  /** Collected at the door (cash and TWINT). */
  collectedRappen: number;
  lastActivity: string | null;
}

export interface Planning {
  campaign: { id: number; name: string };
  depots: { id: number; name: string; lat: number | null; lng: number | null; address: string }[];
  routes: PlanningRoute[];
  /** All confirmed orders; routeId null = not assigned yet, lat null = needs a pin. */
  stops: PlanningStop[];
  /** Per way of travelling: an OSRM server is set, so the order within routes uses real roads and paths. */
  roadDistances: Record<TravelMode, boolean>;
}

/** What the delivery team sees behind the route link. */
export interface DeliveryRoute {
  route: { name: string; color: string; leaders: string | null; travelMode: TravelMode };
  campaign: { name: string; deliveryDate: string; deliveryTimeText: string | null };
  depot: { name: string; address: string; lat: number | null; lng: number | null } | null;
  stops: {
    orderId: number;
    seq: number;
    number: string | null;
    customerName: string;
    address: string;
    lat: number | null;
    lng: number | null;
    phone: string | null;
    notes: string | null;
    items: string;
    pieces: number;
    openRappen: number;
    paymentMethod: 'QR_INVOICE' | 'ON_DELIVERY';
    deliveryStatus: DeliveryStatus;
    paymentStatus: 'OPEN' | 'PAID';
    paidVia: 'BANK' | 'CASH' | 'TWINT' | null;
    /** Note of the delivery team, e.g. "left at the neighbour's". */
    deliveryNote: string | null;
  }[];
  /** Static TWINT code of the club, if configured. */
  twintPayload: string | null;
}
