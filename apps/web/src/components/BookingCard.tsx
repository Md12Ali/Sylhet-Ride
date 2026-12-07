"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatBDT } from "@sylhet-ride/core";
import { useI18n } from "@/i18n/I18nProvider";
import { api, ApiError, isLoggedIn, restoreSession, type BookingView, type Estimate } from "@/lib/api";
import { isInSylhetDistrict } from "@sylhet-ride/core";
import type { MapPoint } from "./MapPicker";
import { PlaceSearch } from "./PlaceSearch";

const MapPicker = dynamic(() => import("./MapPicker"), {
  ssr: false,
  loading: () => <div className="h-72 w-full animate-pulse bg-mint/60" />,
});

export interface RoutePoint extends MapPoint {
  label: string;
}

type Field = "pickup" | "destination";

export function BookingCard({ externalDestination }: { externalDestination?: RoutePoint | null }) {
  const { t, locale, num } = useI18n();
  const [pickup, setPickup] = useState<RoutePoint | null>(null);
  const [destination, setDestination] = useState<RoutePoint | null>(null);
  const [picking, setPicking] = useState<Field | null>(null);
  const [locating, setLocating] = useState(false);
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [method, setMethod] = useState<"CASH" | "BKASH">("CASH");
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [booking, setBooking] = useState<BookingView | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const idempotencyKey = useRef<string | null>(null);

  useEffect(() => {
    if (externalDestination) setDestination(externalDestination);
  }, [externalDestination]);

  // Re-estimate whenever both points are set. Debounced so rapid map taps don't hammer the API.
  useEffect(() => {
    setEstimate(null);
    idempotencyKey.current = null;
    if (!pickup || !destination) return;
    const handle = setTimeout(async () => {
      setEstimating(true);
      setError(null);
      try {
        const e = await api<Estimate>("/api/fares/estimate", {
          body: { pickup: { lat: pickup.lat, lng: pickup.lng, address: pickup.label }, dropoff: { lat: destination.lat, lng: destination.lng, address: destination.label } },
        });
        setEstimate(e);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : t.common.error);
      } finally {
        setEstimating(false);
      }
    }, 350);
    return () => clearTimeout(handle);
  }, [pickup, destination, t.common.error]);

  /** Sets a point from GPS or a map tap, checks it is inside Sylhet District, then names it. */
  const setPointWithName = useCallback(
    async (field: Field, p: MapPoint, fallback: string) => {
      if (!isInSylhetDistrict(p)) {
        setError(t.places.outside);
        return;
      }
      setError(null);
      const set = field === "pickup" ? setPickup : setDestination;
      set({ ...p, label: fallback });
      try {
        const r = await api<{ name: string | null; context: string | null }>(`/api/places/reverse?lat=${p.lat}&lng=${p.lng}&lang=${locale}`, { auth: false });
        if (r.name) set((cur) => (cur && cur.lat === p.lat && cur.lng === p.lng ? { ...cur, label: r.name! } : cur));
      } catch {
        /* keep the fallback label */
      }
    },
    [locale, t.places.outside],
  );

  const useCurrentLocation = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setError(t.booking.gpsUnavailable);
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        void setPointWithName("pickup", { lat: pos.coords.latitude, lng: pos.coords.longitude }, t.booking.current);
      },
      (err) => {
        setLocating(false);
        setError(err.code === err.PERMISSION_DENIED ? t.booking.gpsDenied : t.booking.gpsUnavailable);
        setPicking("pickup");
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 30_000 },
    );
  }, [t, setPointWithName]);

  const onMapPick = (p: MapPoint) => {
    const field = picking ?? (!pickup ? "pickup" : "destination");
    void setPointWithName(field, p, t.booking.pinned);
    setPicking(null);
  };

  const findCng = async () => {
    if (!estimate) return;
    setError(null);
    setSubmitting(true);
    try {
      if (!isLoggedIn() && !(await restoreSession())) {
        try {
          sessionStorage.setItem("sr_pending_route", JSON.stringify({ pickup, destination }));
        } catch {
          /* ignore */
        }
        window.location.href = `/login?next=${encodeURIComponent("/#book")}`;
        return;
      }
      // Same key for retries of this estimate → the server never creates a duplicate booking.
      idempotencyKey.current ??= crypto.randomUUID();
      const b = await api<BookingView>("/api/bookings", { body: { estimateId: estimate.estimateId, paymentMethod: method, idempotencyKey: idempotencyKey.current } });
      setBooking(b);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.common.error);
    } finally {
      setSubmitting(false);
    }
  };

  // Restore a route chosen before login.
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("sr_pending_route");
      if (raw) {
        const saved = JSON.parse(raw) as { pickup: RoutePoint | null; destination: RoutePoint | null };
        setPickup(saved.pickup);
        setDestination(saved.destination);
        sessionStorage.removeItem("sr_pending_route");
      }
    } catch {
      /* ignore */
    }
  }, []);

  const km = estimate ? (estimate.distanceMeters / 1000).toFixed(1) : null;
  const mins = estimate ? Math.max(1, Math.round(estimate.durationSec / 60)) : null;

  return (
    <div id="book" className="scroll-mt-24 overflow-hidden rounded-[var(--radius-card)] bg-white shadow-[var(--shadow-lift)] ring-1 ring-black/5">
      <div className="p-5 sm:p-6">
        <h2 className="text-lg font-bold text-charcoal">{t.booking.title}</h2>

        <div className="relative mt-4 space-y-3">
          {/* connector line between A and B */}
          <span aria-hidden className="absolute top-[2.6rem] left-[1.05rem] h-[calc(100%-5.2rem)] w-px border-l-2 border-dotted border-brand-600/40" />
          <PointField
            letter="A"
            tone="brand"
            label={t.booking.pickup}
            placeholder={t.booking.pickupPh}
            value={pickup}
            active={picking === "pickup"}
            onPickMap={() => setPicking(picking === "pickup" ? null : "pickup")}
            onSelect={setPickup}
            onClear={() => setPickup(null)}
          />
          <PointField
            letter="B"
            tone="dark"
            label={t.booking.destination}
            placeholder={t.booking.destinationPh}
            value={destination}
            active={picking === "destination"}
            onPickMap={() => setPicking(picking === "destination" ? null : "destination")}
            onSelect={setDestination}
            onClear={() => setDestination(null)}
          />
        </div>

        <button
          type="button"
          onClick={useCurrentLocation}
          disabled={locating}
          className="mt-3 inline-flex items-center gap-2 rounded-full px-1 py-1 text-sm font-semibold text-brand-700 hover:text-brand-900 disabled:opacity-60"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <circle cx="12" cy="12" r="3.5" />
            <path d="M12 2v3m0 14v3M2 12h3m14 0h3" strokeLinecap="round" />
          </svg>
          {locating ? t.booking.locating : t.booking.useCurrent}
        </button>
      </div>

      <div className="relative border-y border-line">
        <MapPicker pickup={pickup} destination={destination} polyline={estimate?.polyline ?? null} onPick={onMapPick} className="h-56 w-full sm:h-64" />
        {picking && (
          <p className="pointer-events-none absolute inset-x-3 top-3 z-[500] rounded-full bg-charcoal/90 px-4 py-2 text-center text-xs font-medium text-white">
            {t.booking.mapHint} — {picking === "pickup" ? t.booking.setPickup : t.booking.setDestination}
          </p>
        )}
      </div>

      <div className="space-y-4 p-5 sm:p-6" aria-live="polite">
        {estimating && <p className="text-sm text-muted">{t.booking.estimating}</p>}
        {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{error}</p>}

        {estimate && (
          <>
            <dl className="grid grid-cols-3 gap-2 text-center">
              <Stat label={t.booking.distance} value={`${num(km!)} ${t.booking.km}`} />
              <Stat label={t.booking.time} value={`${num(mins!)} ${t.booking.min}`} />
              <Stat label={t.booking.fare} value={formatBDT(estimate.fare.totalPoisha, locale)} highlight />
            </dl>

            <button type="button" onClick={() => setShowBreakdown((s) => !s)} className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline" aria-expanded={showBreakdown}>
              {t.booking.breakdown}
            </button>
            {showBreakdown && (
              <ul className="space-y-1 rounded-xl bg-surface p-3 text-sm">
                {estimate.fare.lines.map((l) => (
                  <li key={l.code} className="flex justify-between">
                    <span className="text-ink">{t.fareLines[l.code] ?? l.label}</span>
                    <span className="font-medium tabular-nums">{l.amountPoisha < 0 ? "−" : ""}{formatBDT(Math.abs(l.amountPoisha), locale)}</span>
                  </li>
                ))}
              </ul>
            )}

            {estimate.isDemoFare && <p className="rounded-xl bg-tea/30 px-3 py-2 text-xs font-medium text-brand-950">{t.booking.demoFare}</p>}
            <p className="text-xs text-muted">{t.booking.estimateNote}</p>

            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-charcoal">{t.booking.payment}</legend>
              <div className="grid grid-cols-2 gap-2">
                {(["CASH", "BKASH"] as const).map((m) => (
                  <label key={m} className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 px-3 py-2.5 text-sm font-semibold transition ${method === m ? "border-brand-700 bg-mint text-brand-900" : "border-line text-ink hover:border-brand-600/40"}`}>
                    <input type="radio" name="payment" value={m} checked={method === m} onChange={() => setMethod(m)} className="sr-only" />
                    {m === "CASH" ? t.booking.cash : t.booking.bkash}
                  </label>
                ))}
              </div>
            </fieldset>
          </>
        )}

        {booking ? (
          <div className="rounded-xl bg-mint p-4 text-sm text-brand-950">
            <p className="font-bold">{booking.code}</p>
            <p>{t.status[booking.status] ?? booking.status}</p>
          </div>
        ) : (
          <button
            type="button"
            onClick={findCng}
            disabled={!estimate || submitting}
            className="w-full rounded-2xl bg-brand-800 px-5 py-4 text-base font-bold text-white shadow-[var(--shadow-card)] transition hover:bg-brand-900 disabled:cursor-not-allowed disabled:bg-brand-800/40"
          >
            {submitting ? "…" : t.booking.findCng}
          </button>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`rounded-xl px-2 py-3 ${highlight ? "bg-brand-800 text-white" : "bg-surface"}`}>
      <dt className={`text-[0.7rem] font-medium uppercase tracking-wide ${highlight ? "text-white/75" : "text-muted"}`}>{label}</dt>
      <dd className="mt-0.5 text-lg font-extrabold tabular-nums">{value}</dd>
    </div>
  );
}

function PointField(props: {
  letter: string;
  tone: "brand" | "dark";
  label: string;
  placeholder: string;
  value: RoutePoint | null;
  active: boolean;
  onPickMap: () => void;
  onSelect: (p: RoutePoint) => void;
  onClear: () => void;
}) {
  const { t } = useI18n();
  const id = `field-${props.letter}`;
  return (
    <div className={`relative flex items-center gap-3 rounded-2xl border-2 bg-white px-3 py-2.5 transition ${props.active ? "border-emerald-accent" : "border-line"}`}>
      <span className={`grid size-[1.6rem] shrink-0 place-items-center rounded-full text-xs font-bold text-white ${props.tone === "brand" ? "bg-brand-800" : "bg-charcoal"}`} aria-hidden>
        {props.letter}
      </span>
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="block text-[0.7rem] font-semibold uppercase tracking-wide text-muted">{props.label}</label>
        {props.value ? (
          <p className="truncate text-sm font-semibold text-charcoal">{props.value.label}</p>
        ) : (
          <PlaceSearch id={id} placeholder={props.placeholder} onSelect={props.onSelect} />
        )}
      </div>
      {props.value ? (
        <button type="button" onClick={props.onClear} className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface" aria-label={`${t.common.close}: ${props.label}`}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      ) : (
        <button type="button" onClick={props.onPickMap} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${props.active ? "bg-emerald-accent text-brand-950" : "bg-surface text-brand-800 hover:bg-mint"}`}>
          {t.booking.pickOnMap}
        </button>
      )}
    </div>
  );
}
