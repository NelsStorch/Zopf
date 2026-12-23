'use client';

import { useEffect, useRef } from 'react';
import type { LayerGroup, Map as LeafletMap } from 'leaflet';
import type { Planning } from '@zopf/shared';
import 'leaflet/dist/leaflet.css';

/** swisstopo national map (colour), Web Mercator tiles. */
const TILE_URL = 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/{z}/{x}/{y}.jpeg';
const UNASSIGNED = '#78716c';

const escapeHtml = (v: string) =>
  v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export type MapFocus = number | 'unassigned' | null;

/**
 * Interactive swisstopo route map:
 * - Start points (depots) as dark squares marked "S"
 * - Assigned stops as numbered circles in route colour
 * - Unassigned stops as warm-grey circles
 * - Optional route focus dims other routes so dense village clusters stay legible
 */
export function PlanningMap({
  planning,
  selectedId,
  focusedRoute,
  fitNonce,
  placing,
  attribution,
  onSelect,
  onPlace,
}: {
  planning: Planning;
  selectedId: number | null;
  focusedRoute: MapFocus;
  fitNonce: number;
  placing: boolean;
  attribution: string;
  onSelect: (orderId: number) => void;
  onPlace: (lat: number, lng: number) => void;
}) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const handlers = useRef({ onSelect, onPlace, placing });
  handlers.current = { onSelect, onPlace, placing };
  const lastFitNonce = useRef(-1);
  const lastSelected = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    import('leaflet').then((L) => {
      if (cancelled || !element.current || map.current) return;
      const m = L.map(element.current, { zoomControl: true }).setView([47.41, 8.72], 13);
      L.tileLayer(TILE_URL, { maxZoom: 19, maxNativeZoom: 18, attribution }).addTo(m);
      m.on('click', (e) => {
        if (handlers.current.placing) handlers.current.onPlace(e.latlng.lat, e.latlng.lng);
      });
      map.current = m;
      layer.current = L.layerGroup().addTo(m);
      element.current.dispatchEvent(new Event('zopf:ready'));
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, [attribution]);

  useEffect(() => {
    const draw = () =>
      import('leaflet').then((L) => {
        const m = map.current;
        const group = layer.current;
        if (!m || !group) return;
        group.clearLayers();
        const colors = new Map(planning.routes.map((r) => [r.id, r.color]));
        const allBounds: [number, number][] = [];
        const focusBounds: [number, number][] = [];

        // 1. Draw route polylines
        for (const route of planning.routes) {
          const isDimmed = focusedRoute !== null && focusedRoute !== route.id;
          const depot = planning.depots.find((d) => d.id === route.depotId);
          const stops = planning.stops
            .filter((s) => s.routeId === route.id && s.lat !== null && s.lng !== null)
            .sort((a, b) => (a.routeSeq ?? 1e9) - (b.routeSeq ?? 1e9));
          // Along the roads when known; a straight line hides that a street does not go through.
          const line: [number, number][] = route.path ?? [
            ...(depot?.lat != null && depot.lng != null ? [[depot.lat, depot.lng] as [number, number]] : []),
            ...stops.map((s) => [s.lat!, s.lng!] as [number, number]),
          ];
          if (line.length > 1) {
            L.polyline(line, {
              color: route.color,
              weight: focusedRoute === route.id ? 4 : 3,
              opacity: isDimmed ? 0.16 : 0.72,
            }).addTo(group);
          }
        }

        // 2. Draw start points (depots)
        for (const depot of planning.depots) {
          if (depot.lat === null || depot.lng === null) continue;
          allBounds.push([depot.lat, depot.lng]);
          L.marker([depot.lat, depot.lng], {
            icon: L.divIcon({
              className: '',
              html: '<div style="width:26px;height:26px;background:#1c1917;color:#fff;font:800 11px/1 system-ui,sans-serif;display:flex;align-items:center;justify-content:center;border:3px solid #fff;border-radius:7px;box-shadow:0 2px 6px rgba(0,0,0,.45)">S</div>',
              iconSize: [26, 26],
              iconAnchor: [13, 13],
            }),
            zIndexOffset: 1000,
          })
            .bindTooltip(`<strong>Start: ${escapeHtml(depot.name)}</strong><br>${escapeHtml(depot.address)}`)
            .addTo(group);
        }

        // 3. Draw order stops
        for (const stop of planning.stops) {
          if (stop.lat === null || stop.lng === null) continue;
          allBounds.push([stop.lat, stop.lng]);

          const matchesFocus =
            focusedRoute === null || (focusedRoute === 'unassigned' ? stop.routeId === null : stop.routeId === focusedRoute);

          if (matchesFocus) focusBounds.push([stop.lat, stop.lng]);

          const color = stop.routeId ? (colors.get(stop.routeId) ?? UNASSIGNED) : UNASSIGNED;
          const selected = stop.orderId === selectedId;
          const label = stop.routeId && stop.routeSeq ? String(stop.routeSeq) : '•';
          const size = selected ? 32 : 25;
          const opacity = matchesFocus || selected ? 1 : 0.25;

          L.marker([stop.lat, stop.lng], {
            icon: L.divIcon({
              className: '',
              html: `<div style="opacity:${opacity};width:${size}px;height:${size}px;border-radius:50%;background:${color};color:#fff;font:700 11px/1 system-ui,sans-serif;display:flex;align-items:center;justify-content:center;border:${selected ? 4 : 2.5}px solid ${selected ? '#facc15' : '#fff'};box-shadow:0 2px 6px rgba(0,0,0,.4)">${label}</div>`,
              iconSize: [size, size],
              iconAnchor: [size / 2, size / 2],
            }),
            zIndexOffset: selected ? 2000 : matchesFocus ? 500 : 0,
          })
            .bindTooltip(
              `<strong>${escapeHtml(stop.number ?? '')} · ${escapeHtml(stop.customerName)}</strong><br>${escapeHtml(stop.address)}<br>${stop.pieces} × (${escapeHtml(stop.items)})`
            )
            .on('click', () => handlers.current.onSelect(stop.orderId))
            .addTo(group);
        }

        if (lastFitNonce.current !== fitNonce) {
          const target = focusBounds.length > 0 ? focusBounds : allBounds;
          if (target.length > 0) {
            m.fitBounds(target, { padding: [36, 36], maxZoom: 16 });
          }
          lastFitNonce.current = fitNonce;
        } else if (selectedId !== null && selectedId !== lastSelected.current) {
          const chosen = planning.stops.find((s) => s.orderId === selectedId);
          if (chosen?.lat != null && chosen?.lng != null) {
            m.panTo([chosen.lat, chosen.lng], { animate: true });
          }
        }
        lastSelected.current = selectedId;
      });

    draw();
    const el = element.current;
    el?.addEventListener('zopf:ready', draw);
    return () => el?.removeEventListener('zopf:ready', draw);
  }, [planning, selectedId, focusedRoute, fitNonce]);

  return (
    <div
      className={`h-[64vh] min-h-[440px] w-full overflow-hidden rounded-2xl border border-stone-200/95 bg-stone-100 shadow-2xs ${
        placing ? '[&_.leaflet-container]:cursor-crosshair ring-2 ring-amber-400' : ''
      }`}
    >
      <div ref={element} role="application" aria-label="Karte" className="h-full w-full" />
    </div>
  );
}
