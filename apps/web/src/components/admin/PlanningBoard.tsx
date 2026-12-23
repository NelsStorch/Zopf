'use client';

import Link from 'next/link';
import { type FormEvent, useMemo, useState } from 'react';
import {
  formatChf,
  translator,
  type Locale,
  type Planning,
  type PlanningRoute,
  type PlanningStop,
  type RouteInput,
  type TravelMode,
} from '@zopf/shared';
import { api, errorMessage, type ApiResult } from '@/lib/client';
import { type MapFocus, PlanningMap } from './PlanningMap';
import { RouteHandover } from './RouteHandover';
import { Button, Field, inputClass, Notice } from './ui';

const ROUTE_COLORS = ['#003d8f', '#e20031', '#0d9488', '#d97706', '#7c3aed', '#0284c7', '#15803d', '#be185d'];

const bySeq = (a: PlanningStop, b: PlanningStop) =>
  (a.routeSeq ?? 1e9) - (b.routeSeq ?? 1e9) || (a.number ?? '').localeCompare(b.number ?? '');

/**
 * Structured Route Planning Workbench:
 * 1. Scannable KPI strip (total stops, breads, assignment completion, released routes, cash to collect)
 * 2. Auto-clustering toolbar with live per-route preview & depot selector
 * 3. Interactive map with route filter pills & re-center button
 * 4. Actionable sidebar: unpinned alerts, 1-click unassigned queue, stop inspector, and expandable route cards
 */
export function PlanningBoard({ locale, initial }: { locale: Locale; initial: Planning }) {
  const t = translator(locale);
  const isEn = locale === 'en';
  const chf = (r: number) => `CHF ${formatChf(r, locale)}`;

  const [planning, setPlanning] = useState(initial);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [focusedRoute, setFocusedRoute] = useState<MapFocus>(null);
  const [fitNonce, setFitNonce] = useState(0);
  const [placing, setPlacing] = useState(false);
  const [openRoute, setOpenRoute] = useState<number | null>(() => initial.routes[0]?.id ?? null);
  const [editing, setEditing] = useState<number | null>(null);
  const [editColor, setEditColor] = useState<string>('#003d8f');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const locatedDepots = planning.depots.filter((d) => d.lat !== null);
  const [count, setCount] = useState(Math.max(1, planning.routes.length || Math.ceil(Math.max(1, planning.stops.length) / 12)));
  const [depotIds, setDepotIds] = useState<number[]>(locatedDepots.map((d) => d.id));

  const selected = planning.stops.find((s) => s.orderId === selectedId) ?? null;
  const unassigned = planning.stops.filter((s) => s.routeId === null && s.lat !== null);
  const withoutPoint = planning.stops.filter((s) => s.lat === null);
  const assignedCount = planning.stops.filter((s) => s.routeId !== null).length;
  const totalPieces = planning.stops.reduce((sum, s) => sum + s.pieces, 0);
  const totalOpenRappen = planning.stops.reduce((sum, s) => sum + s.openRappen, 0);
  const anyReleased = planning.routes.some((r) => r.released);
  // Ways of travelling in use (a new route goes on foot); without a server for one, its order is by straight line.
  const modes: TravelMode[] = planning.routes.length > 0 ? planning.routes.map((r) => r.travelMode) : ['FOOT'];
  const roadsEverywhere = modes.every((m) => planning.roadDistances[m]);
  const releasedCount = planning.routes.filter((r) => r.released).length;

  const stopsOf = useMemo(() => {
    const map = new Map<number, PlanningStop[]>();
    for (const r of planning.routes) {
      map.set(r.id, planning.stops.filter((s) => s.routeId === r.id).sort(bySeq));
    }
    return map;
  }, [planning]);

  async function run(call: Promise<ApiResult<Planning>>, fitAfter = false) {
    setBusy(true);
    setError(null);
    const result = await call;
    setBusy(false);
    if (result.ok && result.data) {
      setPlanning(result.data);
      if (fitAfter) setFitNonce((n) => n + 1);
      if (result.data.routes.length > 0 && openRoute === null) {
        setOpenRoute(result.data.routes[0].id);
      }
      return true;
    }
    setError(errorMessage(locale, result));
    return false;
  }

  async function autoPlan(event: FormEvent) {
    event.preventDefault();
    if (planning.routes.length > 0 && !window.confirm(t('planning.replaceConfirm'))) return;
    setFocusedRoute(null);
    const ok = await run(api(`/api/v1/admin/campaigns/${planning.campaign.id}/planning/auto`, 'POST', { count, depotIds }), true);
    if (ok) setSelectedId(null);
  }

  const assign = (orderId: number, routeId: number | null) => run(api(`/api/v1/admin/orders/${orderId}/route`, 'PUT', { routeId }));

  async function place(lat: number, lng: number) {
    if (!selectedId) return;
    if (await run(api(`/api/v1/admin/orders/${selectedId}/location`, 'PUT', { lat, lng }))) {
      setPlacing(false);
    }
  }

  function move(route: PlanningRoute, index: number, delta: number) {
    const ids = (stopsOf.get(route.id) ?? []).map((s) => s.orderId);
    const [id] = ids.splice(index, 1);
    ids.splice(index + delta, 0, id);
    return run(api(`/api/v1/admin/routes/${route.id}/sequence`, 'PUT', { orderIds: ids }));
  }

  async function saveRoute(route: PlanningRoute, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const depot = String(form.get('depotId') ?? '');
    const input: RouteInput = {
      name: String(form.get('name') ?? ''),
      color: editColor || route.color,
      leaders: String(form.get('leaders') ?? ''),
      depotId: depot ? Number(depot) : null,
      travelMode: form.get('travelMode') === 'CAR' ? 'CAR' : 'FOOT',
    };
    if (await run(api(`/api/v1/admin/routes/${route.id}`, 'PUT', input))) setEditing(null);
  }

  if (planning.stops.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
        <p className="text-sm font-medium text-stone-600">{t('planning.empty')}</p>
      </div>
    );
  }

  const approxStopsPerRoute = Math.max(1, Math.round(planning.stops.length / Math.max(1, count)));
  const approxPiecesPerRoute = Math.max(1, Math.round(totalPieces / Math.max(1, count)));

  return (
    <div className="space-y-5">
      {/* 1. KPI & READINESS SUMMARY STRIP */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <span className="text-xs font-semibold text-stone-500">{isEn ? 'Confirmed stops' : 'Bestätigte Stopps'}</span>
          <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums text-stone-950">
            {planning.stops.length}{' '}
            <span className="text-sm font-semibold text-stone-500">
              · {totalPieces} {isEn ? 'loaves' : 'Zöpfe'}
            </span>
          </p>
        </div>

        <div
          className={`rounded-2xl border p-4 shadow-2xs ${
            assignedCount === planning.stops.length && withoutPoint.length === 0
              ? 'border-emerald-200/90 bg-emerald-50/50'
              : 'border-amber-200/90 bg-amber-50/50'
          }`}
        >
          <span className="text-xs font-semibold text-stone-600">{isEn ? 'Assignment status' : 'Zuteilung'}</span>
          <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums text-stone-950">
            {assignedCount} / {planning.stops.length}
          </p>
          <span className="text-[11px] font-medium text-stone-600">
            {withoutPoint.length > 0
              ? t('planning.noLocation', { count: withoutPoint.length })
              : unassigned.length > 0
                ? t('planning.unassigned', { count: unassigned.length })
                : isEn
                  ? 'All stops assigned'
                  : 'Alle Stopps eingeteilt'}
          </span>
        </div>

        <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <span className="text-xs font-semibold text-stone-500">{t('planning.title')}</span>
          <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums text-stone-950">{planning.routes.length}</p>
          <span className="text-[11px] text-stone-500">
            {releasedCount > 0
              ? isEn
                ? `${releasedCount} handed to teams`
                : `${releasedCount} an Lieferteams übergeben`
              : isEn
                ? 'In planning mode'
                : 'In Planung (noch nicht übergeben)'}
          </span>
        </div>

        <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs">
          <span className="text-xs font-semibold text-stone-500">{isEn ? 'Collect at door' : 'An Haustür offen'}</span>
          <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums text-stone-950">{chf(totalOpenRappen)}</p>
          <span className="text-[11px] text-stone-500">{t(roadsEverywhere ? 'planning.roadOn' : 'planning.roadOff')}</span>
        </div>
      </div>

      {/* 2. AUTO-PLANNING & GLOBAL ROUTE ACTIONS TOOLBAR */}
      <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <form onSubmit={autoPlan} method="post" className="flex flex-1 flex-wrap items-end gap-4">
            <div className="space-y-1.5">
              <label htmlFor="route-count" className="block text-xs font-semibold text-stone-800">
                {t('planning.count')}
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={count <= 1 || anyReleased}
                  onClick={() => setCount((c) => Math.max(1, c - 1))}
                  className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-stone-300 bg-white font-bold text-stone-800 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  −
                </button>
                <input
                  id="route-count"
                  type="number"
                  min={1}
                  max={40}
                  disabled={anyReleased}
                  value={count}
                  onChange={(e) => setCount(Math.max(1, Math.min(40, Number(e.target.value) || 1)))}
                  className="h-10 w-16 rounded-xl border border-stone-300 bg-stone-50 text-center text-sm font-extrabold tabular-nums text-stone-950"
                />
                <button
                  type="button"
                  disabled={count >= 40 || anyReleased}
                  onClick={() => setCount((c) => Math.min(40, c + 1))}
                  className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-stone-300 bg-white font-bold text-stone-800 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  +
                </button>
              </div>
              <span className="block text-[11px] tabular-nums text-stone-500">
                ≈ {approxStopsPerRoute} Stopps · {approxPiecesPerRoute} {isEn ? 'loaves/route' : 'Zöpfe pro Route'}
              </span>
            </div>

            <fieldset className="space-y-1.5">
              <legend className="text-xs font-semibold text-stone-800">{t('planning.depots')}</legend>
              {locatedDepots.length === 0 ? (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                  <span>{t('planning.noDepots')}</span>
                  <Link
                    href={`/admin/aktionen/${planning.campaign.id}?tab=depots`}
                    className="font-bold text-brand underline underline-offset-4"
                  >
                    {isEn ? 'Add start point →' : 'Startpunkt erfassen →'}
                  </Link>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {locatedDepots.map((d) => {
                    const checked = depotIds.includes(d.id);
                    return (
                      <label
                        key={d.id}
                        className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          checked ? 'border-brand bg-brand/[0.06] text-stone-950' : 'border-stone-300 bg-white text-stone-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={anyReleased}
                          checked={checked}
                          onChange={(e) => setDepotIds(e.target.checked ? [...depotIds, d.id] : depotIds.filter((x) => x !== d.id))}
                          className="h-3.5 w-3.5 rounded accent-brand"
                        />
                        <span>{d.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </fieldset>

            <div className="pb-4 sm:pb-0">
              <Button type="submit" variant="primary" disabled={busy || depotIds.length === 0 || anyReleased}>
                {t('planning.run')}
              </Button>
            </div>
          </form>

          {/* Secondary Global Actions */}
          <div className="flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3 lg:border-t-0 lg:pt-0">
            <Button onClick={() => run(api(`/api/v1/admin/campaigns/${planning.campaign.id}/routes`, 'POST'))} disabled={busy}>
              + {t('planning.addRoute')}
            </Button>
            {planning.routes.some((r) => r.link) && (
              <a
                href={`/api/v1/admin/campaigns/${planning.campaign.id}/sheets.pdf`}
                target="_blank"
                rel="noopener"
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-stone-800"
              >
                <span>{t('sheet.all')}</span>
              </a>
            )}
          </div>
        </div>

        {anyReleased && (
          <p className="mt-3 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-xs text-stone-600">
            {t('error.routes_released')}
          </p>
        )}
      </div>

      {error && <Notice kind="error">{error}</Notice>}

      {/* 3. SPLIT MAP & ROUTE WORKBENCH */}
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_440px]">
        {/* LEFT: Map Filter Bar + Interactive swisstopo Map */}
        <div className="space-y-3 xl:sticky xl:top-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200/90 bg-white px-3.5 py-2.5 shadow-2xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setFocusedRoute(null);
                  setFitNonce((n) => n + 1);
                }}
                className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                  focusedRoute === null ? 'bg-stone-900 text-white' : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                {isEn ? 'All routes' : 'Alle Routen'}
              </button>

              {unassigned.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setFocusedRoute(focusedRoute === 'unassigned' ? null : 'unassigned');
                    setFitNonce((n) => n + 1);
                  }}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                    focusedRoute === 'unassigned' ? 'bg-stone-700 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  {isEn ? `Unassigned (${unassigned.length})` : `Offen (${unassigned.length})`}
                </button>
              )}

              {planning.routes.map((r) => {
                const active = focusedRoute === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      const next = active ? null : r.id;
                      setFocusedRoute(next);
                      if (next !== null) setOpenRoute(r.id);
                      setFitNonce((n) => n + 1);
                    }}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition-all ${
                      active ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: r.color }} />
                    <span>{r.name}</span>
                    <span className="opacity-70">({r.stops})</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setFitNonce((n) => n + 1)}
              className="cursor-pointer rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-100"
            >
              {isEn ? 'Center map' : 'Zentrieren'}
            </button>
          </div>

          {placing && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-950"
            >
              <span>📍 {t('planning.placing')}</span>
              <button type="button" className="cursor-pointer font-bold underline" onClick={() => setPlacing(false)}>
                {t('planning.cancelPlacing')}
              </button>
            </div>
          )}

          <PlanningMap
            planning={planning}
            selectedId={selectedId}
            focusedRoute={focusedRoute}
            fitNonce={fitNonce}
            placing={placing}
            attribution={t('planning.mapAttribution')}
            onSelect={(id) => {
              setSelectedId(id);
              setPlacing(false);
              const stop = planning.stops.find((s) => s.orderId === id);
              if (stop?.routeId) setOpenRoute(stop.routeId);
            }}
            onPlace={place}
          />

          <div className="flex flex-wrap items-center gap-4 px-1 text-[11px] text-stone-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-stone-900 text-[9px] font-bold text-white">
                S
              </span>
              <span>{t('planning.depots')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-full bg-brand" />
              <span>{isEn ? 'Assigned stop (with sequence)' : 'Zugeteilter Stopp (mit Reihenfolge)'}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-full bg-stone-500" />
              <span>{isEn ? 'Unassigned stop' : 'Noch nicht zugeteilt'}</span>
            </span>
          </div>
        </div>

        {/* RIGHT: Actionable Route & Stop Workbench */}
        <aside className="space-y-4">
          {/* A. Missing Coordinates Alert Queue */}
          {withoutPoint.length > 0 && (
            <section className="space-y-2.5 rounded-2xl border border-amber-300 bg-amber-50/70 p-4">
              <div>
                <h2 className="text-sm font-bold text-amber-950">{t('planning.noLocation', { count: withoutPoint.length })}</h2>
                <p className="text-xs text-amber-900/80">{t('planning.noLocationHint')}</p>
              </div>
              <div className="divide-y divide-amber-200/70">
                {withoutPoint.map((s) => (
                  <div key={s.orderId} className="flex items-center justify-between gap-2 py-2 text-xs">
                    <button type="button" onClick={() => setSelectedId(s.orderId)} className="min-w-0 flex-1 cursor-pointer text-left">
                      <span className="block truncate font-bold text-stone-950">{s.customerName}</span>
                      <span className="block truncate text-stone-600">{s.address}</span>
                    </button>
                    <Button
                      variant="primary"
                      onClick={() => {
                        setSelectedId(s.orderId);
                        setPlacing(true);
                      }}
                    >
                      📍 {t('planning.placePin')}
                    </Button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* B. Unassigned Stops Queue with Direct 1-Click Route Dropdown */}
          {unassigned.length > 0 && (
            <section className="space-y-2.5 rounded-2xl border border-stone-200/95 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-stone-950">{t('planning.unassigned', { count: unassigned.length })}</h2>
                <span className="text-[11px] text-stone-500">
                  {isEn ? 'Assign directly or auto-plan' : 'Direkt zuteilen oder automatisch planen'}
                </span>
              </div>
              <div className="max-h-60 divide-y divide-stone-100 overflow-y-auto pr-1">
                {unassigned.map((s) => (
                  <div key={s.orderId} className="flex items-center justify-between gap-2 py-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(s.orderId);
                        setPlacing(false);
                      }}
                      className={`min-w-0 flex-1 cursor-pointer text-left ${
                        s.orderId === selectedId ? 'font-bold text-brand' : 'text-stone-800 hover:text-stone-950'
                      }`}
                    >
                      <span className="block truncate font-semibold">
                        {s.customerName} <span className="font-normal text-stone-400">({s.pieces}×)</span>
                      </span>
                      <span className="block truncate text-[11px] text-stone-500">{s.address}</span>
                    </button>

                    {planning.routes.length > 0 && (
                      <select
                        aria-label={`${t('planning.assignTo')}: ${s.customerName}`}
                        value=""
                        disabled={busy}
                        onChange={(e) => {
                          if (e.target.value) assign(s.orderId, Number(e.target.value));
                        }}
                        className="h-8 max-w-[130px] rounded-lg border border-stone-300 bg-stone-50 px-2 text-xs font-semibold text-stone-800"
                      >
                        <option value="">{isEn ? 'Assign…' : 'Zuteilen…'}</option>
                        {planning.routes.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* C. Selected Stop Inspector Card */}
          {selected && (
            <section className="space-y-3 rounded-2xl border-2 border-brand/35 bg-white p-4 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="block font-mono text-[11px] font-bold text-brand">{selected.number}</span>
                  <h3 className="text-base font-extrabold text-stone-950">{selected.customerName}</h3>
                  <p className="text-xs text-stone-600">{selected.address}</p>
                </div>
                <button
                  type="button"
                  aria-label={t('delivery.close')}
                  onClick={() => {
                    setSelectedId(null);
                    setPlacing(false);
                  }}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                >
                  ✕
                </button>
              </div>

              <div className="rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-800">
                <span className="font-semibold">{selected.items}</span>
                {selected.openRappen > 0 && (
                  <span className="mt-1 block font-bold text-amber-800">{t('planning.collect', { amount: chf(selected.openRappen) })}</span>
                )}
                {selected.notes && <p className="mt-1 italic text-stone-600">«{selected.notes}»</p>}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="flex flex-1 items-center gap-2 text-xs font-semibold text-stone-700">
                  <span>{t('planning.assignTo')}:</span>
                  <select
                    value={selected.routeId ?? ''}
                    disabled={busy}
                    onChange={(e) => assign(selected.orderId, e.target.value ? Number(e.target.value) : null)}
                    className="h-9 flex-1 rounded-xl border border-stone-300 bg-white px-2.5 text-xs font-bold text-stone-900"
                  >
                    <option value="">{t('planning.none')}</option>
                    {planning.routes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </label>

                <Button onClick={() => setPlacing(true)} disabled={placing}>
                  📍 {selected.lat === null ? t('planning.placePin') : t('planning.movePin')}
                </Button>
              </div>
            </section>
          )}

          {/* D. Route Cards */}
          <div className="space-y-3">
            {planning.routes.map((route) => {
              const stops = stopsOf.get(route.id) ?? [];
              const open = openRoute === route.id;
              const depotName = planning.depots.find((d) => d.id === route.depotId)?.name;

              return (
                <section
                  key={route.id}
                  className="overflow-hidden rounded-2xl border border-stone-200/95 bg-white shadow-2xs"
                  style={{ borderLeft: `6px solid ${route.color}` }}
                >
                  <button
                    type="button"
                    className="flex w-full cursor-pointer items-start justify-between gap-3 p-4 text-left transition-colors hover:bg-stone-50/70"
                    onClick={() => setOpenRoute(open ? null : route.id)}
                    aria-expanded={open}
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-extrabold text-stone-950">{route.name}</span>
                        {route.released ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                            {t('planning.released')}
                          </span>
                        ) : (
                          <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-600">
                            {isEn ? 'Draft' : 'Planung'}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium tabular-nums text-stone-600">
                        <span className="font-bold text-stone-900">{t('planning.stops', { count: route.stops })}</span>
                        <span>
                          · {route.pieces} {isEn ? 'loaves' : 'Zöpfe'}
                        </span>
                        <span>· {t(route.travelMode === 'CAR' ? 'planning.modeCar' : 'planning.modeFoot')}</span>
                        <span>
                          · {t(route.path ? 'planning.roadLength' : 'planning.length', { km: (route.lengthMeters / 1000).toFixed(1) })}
                        </span>
                        {route.openRappen > 0 && (
                          <span className="font-semibold text-amber-800">· {t('planning.collect', { amount: chf(route.openRappen) })}</span>
                        )}
                      </div>

                      {(depotName || route.leaders) && (
                        <p className="text-[11px] text-stone-500">
                          {[depotName && `Start: ${depotName}`, route.leaders && `Team: ${route.leaders}`].filter(Boolean).join(' · ')}
                        </p>
                      )}

                      {(route.released || route.delivered > 0) && (
                        <div className="space-y-1 pt-1">
                          <div className="flex flex-wrap items-center justify-between text-xs">
                            <span className="font-bold text-stone-800">
                              {t('planning.progress', { done: route.delivered + route.notHome, total: route.stops })}
                            </span>
                            {route.collectedRappen > 0 && (
                              <span className="font-semibold text-emerald-800">
                                {t('delivery.collected', { amount: chf(route.collectedRappen) })}
                              </span>
                            )}
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-stone-200">
                            <div
                              className="h-full transition-all"
                              style={{
                                width: `${route.stops ? ((route.delivered + route.notHome) / route.stops) * 100 : 0}%`,
                                background: route.color,
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <span
                      aria-hidden="true"
                      className={`mt-1 text-xs text-stone-400 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
                    >
                      ▼
                    </span>
                  </button>

                  {open && (
                    <div className="space-y-4 border-t border-stone-100 p-4">
                      {/* 1. Route Settings / Actions */}
                      {editing === route.id ? (
                        <form
                          method="post"
                          onSubmit={(e) => saveRoute(route, e)}
                          className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5"
                        >
                          <Field label={t('planning.name')}>
                            <input name="name" required maxLength={80} defaultValue={route.name} className={inputClass} />
                          </Field>

                          <div className="space-y-1.5">
                            <span className="block text-xs font-semibold text-stone-800">{t('planning.color')}</span>
                            <div className="flex flex-wrap items-center gap-2">
                              {ROUTE_COLORS.map((hex) => (
                                <button
                                  key={hex}
                                  type="button"
                                  aria-label={hex}
                                  onClick={() => setEditColor(hex)}
                                  className={`h-7 w-7 cursor-pointer rounded-full border-2 transition-transform ${
                                    editColor.toLowerCase() === hex.toLowerCase() ? 'scale-110 border-stone-950' : 'border-white shadow-2xs'
                                  }`}
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                              <input
                                type="color"
                                value={editColor}
                                onChange={(e) => setEditColor(e.target.value)}
                                className="h-7 w-9 cursor-pointer rounded border border-stone-300 bg-white p-0.5"
                              />
                            </div>
                          </div>

                          <Field label={t('planning.leaders')}>
                            <input
                              name="leaders"
                              maxLength={200}
                              placeholder={isEn ? 'e.g. Anna & Lukas' : 'z. B. Anna & Lukas'}
                              defaultValue={route.leaders ?? ''}
                              className={inputClass}
                            />
                          </Field>

                          <Field label={t('planning.depot')}>
                            <select name="depotId" defaultValue={route.depotId ?? ''} className={inputClass}>
                              <option value="">{t('planning.none')}</option>
                              {planning.depots.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.name}
                                </option>
                              ))}
                            </select>
                          </Field>

                          <Field label={t('planning.travelMode')} hint={t('planning.travelModeHint')}>
                            <select name="travelMode" defaultValue={route.travelMode} className={inputClass}>
                              <option value="FOOT">{t('planning.modeFoot')}</option>
                              <option value="CAR">{t('planning.modeCar')}</option>
                            </select>
                          </Field>

                          <div className="flex gap-2 pt-1">
                            <Button type="submit" variant="primary" disabled={busy}>
                              {t('common.save')}
                            </Button>
                            <Button onClick={() => setEditing(null)}>{t('common.cancel')}</Button>
                          </div>
                        </form>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap gap-1.5">
                            <Button
                              onClick={() => {
                                setEditing(route.id);
                                setEditColor(route.color);
                              }}
                            >
                              {t('planning.edit')}
                            </Button>
                            <Button
                              disabled={busy || stops.length < 2}
                              onClick={() => run(api(`/api/v1/admin/routes/${route.id}/optimize`, 'POST'))}
                            >
                              ↻ {t('planning.optimize')}
                            </Button>
                          </div>
                          <Button
                            variant="danger"
                            disabled={busy}
                            onClick={() =>
                              window.confirm(t('planning.deleteConfirm')) && run(api(`/api/v1/admin/routes/${route.id}`, 'DELETE'))
                            }
                          >
                            {t('planning.deleteRoute')}
                          </Button>
                        </div>
                      )}

                      {/* 2. Ordered Stop Sequence */}
                      {stops.length === 0 ? (
                        <p className="rounded-xl bg-stone-50 p-3 text-xs text-stone-500">
                          {isEn ? 'No stops assigned to this route yet.' : 'Dieser Route sind noch keine Stopps zugeteilt.'}
                        </p>
                      ) : (
                        <ol className="divide-y divide-stone-100 rounded-xl border border-stone-200/80 bg-white">
                          {stops.map((s, index) => {
                            const isSelected = s.orderId === selectedId;
                            return (
                              <li
                                key={s.orderId}
                                className={`flex items-center gap-2.5 px-3 py-2.5 text-xs transition-colors ${
                                  isSelected ? 'bg-brand/[0.06]' : 'hover:bg-stone-50/70'
                                }`}
                              >
                                <span
                                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums text-white"
                                  style={{ backgroundColor: route.color }}
                                >
                                  {index + 1}
                                </span>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedId(s.orderId);
                                    setPlacing(false);
                                  }}
                                  className="min-w-0 flex-1 cursor-pointer text-left"
                                >
                                  <span className="block truncate font-bold text-stone-950">
                                    {s.customerName} <span className="font-semibold text-stone-500">({s.pieces}×)</span>
                                  </span>
                                  <span className="block truncate text-[11px] text-stone-500">{s.address}</span>
                                </button>

                                {s.deliveryStatus === 'DELIVERED' && (
                                  <span className="font-bold text-emerald-700" title={t('orders.delivered')}>
                                    ✓
                                  </span>
                                )}
                                {s.deliveryStatus === 'NOT_HOME' && (
                                  <span className="font-bold text-red-600" title={t('orders.notHome')}>
                                    ✗
                                  </span>
                                )}

                                <div className="flex shrink-0 items-center gap-0.5">
                                  <button
                                    type="button"
                                    aria-label="↑"
                                    disabled={busy || index === 0}
                                    onClick={() => move(route, index, -1)}
                                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-30"
                                  >
                                    ↑
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="↓"
                                    disabled={busy || index === stops.length - 1}
                                    onClick={() => move(route, index, 1)}
                                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-30"
                                  >
                                    ↓
                                  </button>
                                </div>
                              </li>
                            );
                          })}
                        </ol>
                      )}

                      {/* 3. Team Handover & PDF Route Sheet */}
                      <RouteHandover locale={locale} route={route} busy={busy} run={run} />
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
