"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { coverageFor, dateToDhakaLocal, dhakaLocalToDate, formatBDT, isInSylhetDistrict, normaliseNid, validateScheduledTime, VEHICLES, VEHICLE_TYPES } from "@sylhet-ride/core";
import { useI18n } from "@/i18n/I18nProvider";
import { api, ApiError, isLoggedIn, restoreSession, type BookingView, type CustomerMe, type Estimate, type VehicleTypeCode } from "@/lib/api";
import type { MapPoint, UserLocation } from "./MapPicker";
import { PlaceSearch } from "./PlaceSearch";
import { VehicleIcon } from "./VehicleIcon";

const MapPicker = dynamic(() => import("./MapPicker"), {
  ssr: false,
  loading: () => <div className="h-72 w-full animate-pulse bg-mint/60" />,
});

export interface RoutePoint extends MapPoint {
  label: string;
}

type Field = "pickup" | "destination";
type PayCode = "CASH" | "BKASH" | "SSLCOMMERZ";
const PURPOSES = ["AIRPORT", "HOSPITAL", "SIGHTSEEING", "OTHER"] as const;

/** Default pre-book time: about an hour from now, on a quarter hour, in Bangladesh time. */
function defaultPickupLocal() {
  const d = new Date(Date.now() + 75 * 60_000);
  d.setUTCMinutes(Math.floor(d.getUTCMinutes() / 15) * 15, 0, 0);
  return dateToDhakaLocal(d);
}

export function BookingCard({ externalDestination, externalVehicle }: { externalDestination?: RoutePoint | null; externalVehicle?: VehicleTypeCode | null }) {
  const { t, locale, num } = useI18n();
  const [vehicle, setVehicle] = useState<VehicleTypeCode>("CNG");
  const [pickup, setPickup] = useState<RoutePoint | null>(null);
  const [destination, setDestination] = useState<RoutePoint | null>(null);
  const [picking, setPicking] = useState<Field | null>(null);
  const [locating, setLocating] = useState(false);
  const [userLoc, setUserLoc] = useState<UserLocation | null>(null);
  const [gpsNote, setGpsNote] = useState<string | null>(null);
  const [pickupFromGps, setPickupFromGps] = useState(false);
  const pickupRef = useRef<RoutePoint | null>(null);
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [method, setMethod] = useState<PayCode>("CASH");
  const [payAvailable, setPayAvailable] = useState<Record<PayCode, boolean>>({ CASH: true, BKASH: false, SSLCOMMERZ: false });
  const [mode, setMode] = useState<"now" | "later">("now");
  const [whenLocal, setWhenLocal] = useState<string>(() => defaultPickupLocal());
  const [purpose, setPurpose] = useState<(typeof PURPOSES)[number]>("AIRPORT");
  const [note, setNote] = useState("");
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [booking, setBooking] = useState<BookingView | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [nidStep, setNidStep] = useState<CustomerMe | null>(null);
  const idempotencyKeys = useRef<Record<string, string>>({});

  pickupRef.current = pickup;
  const info = VEHICLES[vehicle];
  const scheduled = mode === "later";
  const nationwide = coverageFor(vehicle, scheduled) === "NATIONWIDE";
  const scheduledAt = scheduled ? dhakaLocalToDate(whenLocal) : null;
  const scheduleProblem = scheduled ? (scheduledAt ? validateScheduledTime(scheduledAt, new Date()) : "INVALID") : null;

  // Which payment methods are switched on (online ones only once their gateway is connected).
  useEffect(() => {
    api<{ paymentMethods: { code: PayCode; available: boolean }[] }>("/api/public/config", { auth: false })
      .then((c) => setPayAvailable(Object.fromEntries(c.paymentMethods.map((m) => [m.code, m.available])) as Record<PayCode, boolean>))
      .catch(() => undefined);
  }, []);
  const vName = (v: VehicleTypeCode) => (locale === "bn" ? VEHICLES[v].bn : VEHICLES[v].en);

  useEffect(() => {
    if (externalDestination) setDestination(externalDestination);
  }, [externalDestination]);
  useEffect(() => {
    if (externalVehicle) setVehicle(externalVehicle);
  }, [externalVehicle]);

  // One estimate call returns fares for every vehicle; debounced so rapid map taps don't hammer the API.
  useEffect(() => {
    setEstimate(null);
    setNidStep(null);
    if (!pickup || !destination) return;
    const handle = setTimeout(async () => {
      setEstimating(true);
      setError(null);
      try {
        const e = await api<Estimate>("/api/fares/estimate", {
          body: { pickup: { lat: pickup.lat, lng: pickup.lng, address: pickup.label }, dropoff: { lat: destination.lat, lng: destination.lng, address: destination.label }, scheduled },
        });
        setEstimate(e);
        // An intercity destination: move the customer to the first vehicle that can go there.
        const current = e.options.find((o) => o.vehicleType === vehicle);
        if (current && !current.available) {
          const firstOk = e.options.find((o) => o.available);
          if (firstOk) setVehicle(firstOk.vehicleType);
        }
      } catch (err) {
        setError(err instanceof ApiError ? err.message : t.common.error);
      } finally {
        setEstimating(false);
      }
    }, 350);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickup, destination, scheduled, t.common.error]);

  /** Sets a point from GPS or a map tap, checks the service area, then names it. */
  const setPointWithName = useCallback(
    async (field: Field, p: MapPoint, fallback: string) => {
      // Pickups are always in Sylhet District; destinations too unless a nationwide vehicle is chosen.
      if ((field === "pickup" || !nationwide) && !isInSylhetDistrict(p)) {
        setError(t.places.outside);
        return;
      }
      setError(null);
      const set = field === "pickup" ? setPickup : setDestination;
      set({ ...p, label: fallback });
      try {
        const r = await api<{ name: string | null; context: string | null; insideBangladesh: boolean }>(`/api/places/reverse?lat=${p.lat}&lng=${p.lng}&lang=${locale}`, { auth: false });
        if (!r.insideBangladesh) {
          set(null);
          setError(t.places.outside);
          return;
        }
        if (r.name) set((cur) => (cur && cur.lat === p.lat && cur.lng === p.lng ? { ...cur, label: r.name! } : cur));
      } catch {
        /* keep the fallback label */
      }
    },
    [locale, nationwide, t.places.outside],
  );

  /**
   * Uber / Bolt style: a GPS fix always moves the blue "you are here" dot.
   * It becomes the pickup when asked to (button) or when no pickup is set yet (app just opened).
   */
  const applyFix = useCallback(
    (pos: GeolocationPosition, makePickup: boolean) => {
      const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setUserLoc({ ...p, accuracy: pos.coords.accuracy });
      if (!makePickup) return;
      if (!isInSylhetDistrict(p)) {
        setGpsNote(t.booking.gpsOutside);
        return;
      }
      setGpsNote(null);
      setPickupFromGps(true);
      void setPointWithName("pickup", p, t.booking.current);
    },
    [t, setPointWithName],
  );

  // The live GPS watch below is started once; this ref keeps it using the latest language and settings.
  const applyFixRef = useRef(applyFix);
  applyFixRef.current = applyFix;

  const useCurrentLocation = useCallback(() => {
    if (typeof window !== "undefined" && !window.isSecureContext) {
      setError(t.booking.gpsInsecure);
      return;
    }
    if (!("geolocation" in navigator)) {
      setError(t.booking.gpsUnavailable);
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        applyFix(pos, true);
      },
      (err) => {
        setLocating(false);
        setError(err.code === err.PERMISSION_DENIED ? t.booking.gpsDenied : t.booking.gpsUnavailable);
        setPicking("pickup");
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 10_000 },
    );
  }, [t, applyFix]);

  // On open: find the customer straight away and keep the blue dot live while the page is open.
  useEffect(() => {
    if (typeof window === "undefined" || !window.isSecureContext || !("geolocation" in navigator)) return;
    let watchId: number | null = null;
    let first = true;
    let stopped = false;
    const start = () => {
      if (stopped) return;
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          // First fix fills the pickup if the customer hasn't chosen one yet.
          applyFixRef.current(pos, first && !pickupRef.current);
          first = false;
        },
        () => undefined, // silent on open; the button shows errors when pressed
        { enableHighAccuracy: true, timeout: 20_000, maximumAge: 10_000 },
      );
    };
    // Don't nag people who already said no; everyone else gets the normal browser prompt.
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" as PermissionName })
        .then((st) => (st.state === "denied" ? undefined : start()))
        .catch(start);
    } else start();
    return () => {
      stopped = true;
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onMapPick = (p: MapPoint) => {
    const field = picking ?? (!pickup ? "pickup" : "destination");
    if (field === "pickup") setPickupFromGps(false);
    void setPointWithName(field, p, t.booking.pinned);
    setPicking(null);
  };
  const onPinDrag = (field: Field, p: MapPoint) => {
    if (field === "pickup") setPickupFromGps(false);
    void setPointWithName(field, p, t.booking.pinned);
  };

  const selected = estimate?.options.find((o) => o.vehicleType === vehicle);
  const selectedOk = selected && selected.available ? selected : null;

  const ensureLoggedIn = async () => {
    if (isLoggedIn() || (await restoreSession())) return true;
    try {
      sessionStorage.setItem("sr_pending_route", JSON.stringify({ pickup, destination, vehicle }));
    } catch {
      /* ignore */
    }
    window.location.href = `/login?next=${encodeURIComponent("/#book")}`;
    return false;
  };

  const createBooking = async () => {
    if (!selectedOk) return;
    // Same key for retries of this estimate → the server never creates a duplicate booking.
    const key = (idempotencyKeys.current[selectedOk.estimateId] ??= crypto.randomUUID());
    const b = await api<BookingView>("/api/bookings", {
      body: {
        estimateId: selectedOk.estimateId,
        paymentMethod: method,
        idempotencyKey: key,
        ...(scheduled && scheduledAt ? { scheduledFor: scheduledAt.toISOString(), tripPurpose: purpose, customerNote: note.trim() || undefined } : {}),
      },
    });
    setBooking(b);
    setNidStep(null);
    // Ride now → straight to live tracking (driver, PIN, SOS, payment). Pre-bookings stay here with a link.
    if (!b.scheduledFor) window.location.href = `/rides/${b.id}`;
  };

  const findRide = async () => {
    if (!selectedOk) return;
    if (scheduleProblem) {
      setError(scheduleProblem === "TOO_FAR" ? t.prebook.tooFar : t.prebook.tooSoon);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      if (!(await ensureLoggedIn())) return;
      if (selectedOk.requiresCustomerNid) {
        const me = await api<CustomerMe>("/api/customers/me");
        if (!me.nidProvided) {
          setNidStep(me); // ask for NID first; booking continues from the NID form
          return;
        }
      }
      await createBooking();
    } catch (err) {
      if (err instanceof ApiError && err.code === "NID_REQUIRED") {
        try {
          setNidStep(await api<CustomerMe>("/api/customers/me"));
        } catch {
          setError(err.message);
        }
      } else if (err instanceof ApiError && err.code === "ACTIVE_BOOKING_EXISTS") {
        // Take the customer to the ride they already have instead of a dead end.
        const act = await api<{ booking: { id: string } | null }>("/api/bookings/active").catch(() => null);
        if (act?.booking) window.location.href = `/rides/${act.booking.id}`;
        else setError(err.message);
      } else setError(err instanceof ApiError ? err.message : t.common.error);
    } finally {
      setSubmitting(false);
    }
  };

  // Restore a route chosen before login.
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("sr_pending_route");
      if (raw) {
        const saved = JSON.parse(raw) as { pickup: RoutePoint | null; destination: RoutePoint | null; vehicle?: VehicleTypeCode };
        if (saved.vehicle) setVehicle(saved.vehicle);
        setPickup(saved.pickup);
        setDestination(saved.destination);
        sessionStorage.removeItem("sr_pending_route");
      }
    } catch {
      /* ignore */
    }
  }, []);

  const km = estimate ? (estimate.distanceMeters / 1000).toFixed(estimate.distanceMeters > 20000 ? 0 : 1) : null;
  const mins = estimate ? Math.max(1, Math.round(estimate.durationSec / 60)) : null;
  const time = mins == null ? null : mins >= 90 ? `${num(Math.floor(mins / 60))} ${locale === "bn" ? "ঘণ্টা" : "h"} ${num(mins % 60)} ${t.booking.min}` : `${num(mins)} ${t.booking.min}`;

  return (
    <div id="book" className="scroll-mt-24 overflow-hidden rounded-[var(--radius-card)] bg-white shadow-[var(--shadow-lift)] ring-1 ring-black/5">
      <div className="p-5 sm:p-6">
        <div className="grid grid-cols-2 gap-1 rounded-2xl bg-surface p-1" role="tablist" aria-label={t.prebook.later}>
          {(["now", "later"] as const).map((m) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={`rounded-xl py-2.5 text-sm font-bold transition ${mode === m ? "bg-white text-brand-900 shadow-[var(--shadow-card)]" : "text-muted hover:text-ink"}`}>
              {m === "now" ? t.prebook.now : t.prebook.later}
            </button>
          ))}
        </div>

        {scheduled && (
          <div className="mt-4 space-y-3 rounded-2xl bg-mint/50 p-4">
            <p className="text-sm text-brand-950">{t.prebook.intro}</p>
            <label className="block">
              <span className="text-sm font-semibold text-ink">{t.prebook.when}</span>
              <input
                type="datetime-local"
                value={whenLocal}
                min={dateToDhakaLocal(new Date(Date.now() + 30 * 60_000))}
                max={dateToDhakaLocal(new Date(Date.now() + 30 * 86_400_000))}
                step={300}
                onChange={(e) => setWhenLocal(e.target.value)}
                className="mt-1 w-full rounded-xl border-2 border-line bg-white px-3 py-2.5 text-[16px] font-semibold outline-none focus:border-emerald-accent"
              />
              <span className="mt-1 block text-xs text-muted">{t.prebook.tz}</span>
            </label>
            {scheduleProblem && scheduleProblem !== "INVALID" && <p className="text-xs font-semibold text-red-800">{scheduleProblem === "TOO_FAR" ? t.prebook.tooFar : t.prebook.tooSoon}</p>}
            <div>
              <span className="text-sm font-semibold text-ink">{t.prebook.purpose}</span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {PURPOSES.map((p) => (
                  <button key={p} type="button" aria-pressed={purpose === p} onClick={() => setPurpose(p)} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${purpose === p ? "bg-brand-800 text-white" : "bg-white text-ink ring-1 ring-line"}`}>
                    {t.prebook.purposes[p]}
                  </button>
                ))}
              </div>
            </div>
            <label className="block">
              <span className="text-sm font-semibold text-ink">{t.prebook.note}</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder={t.prebook.notePh} className="mt-1 w-full rounded-xl border-2 border-line bg-white px-3 py-2.5 text-[16px] outline-none focus:border-emerald-accent" />
            </label>
          </div>
        )}

        <h2 className="mt-5 text-lg font-bold text-charcoal">{t.vehicles.title}</h2>
        <div className="mt-3 grid grid-cols-4 gap-2" role="radiogroup" aria-label={t.vehicles.title}>
          {VEHICLE_TYPES.map((v) => {
            const opt = estimate?.options.find((o) => o.vehicleType === v);
            const unavailable = opt && !opt.available;
            return (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={vehicle === v}
                disabled={Boolean(unavailable)}
                onClick={() => setVehicle(v)}
                className={`flex min-w-0 flex-col items-center rounded-2xl border-2 px-1 pt-2 pb-2 text-center transition ${vehicle === v ? "border-brand-700 bg-mint text-brand-900" : "border-line text-ink hover:border-brand-600/40"} disabled:cursor-not-allowed disabled:opacity-40`}
              >
                <VehicleIcon type={v} size={44} />
                <span className="mt-1 text-xs font-bold sm:text-sm">{vName(v)}</span>
                <span className="text-[0.68rem] font-semibold tabular-nums text-muted">
                  {opt?.available ? formatBDT(opt.fare.totalPoisha, locale) : `${num(VEHICLES[v].seats)} ${VEHICLES[v].seats === 1 ? t.vehicles.seat : t.vehicles.seats}`}
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs font-medium text-muted">
          {locale === "bn" ? info.descriptionBn : info.descriptionEn}
          {info.requiresCustomerNid && <span className="ml-1 rounded-full bg-tea/40 px-2 py-0.5 text-[0.68rem] font-semibold text-brand-950">{t.vehicles.nidRequired}</span>}
        </p>
        {scheduled && vehicle === "MOTORCYCLE" && <p className="mt-1 text-xs font-semibold text-brand-800">{t.prebook.motorcycleFar}</p>}
        {vehicle === "CNG" && (scheduled || estimate?.isIntercity) && <p className="mt-1 text-xs text-muted">{t.prebook.cngLimit}</p>}

        <div className="relative mt-4 space-y-3">
          <span aria-hidden className="absolute top-[2.6rem] left-[1.05rem] h-[calc(100%-5.2rem)] w-px border-l-2 border-dotted border-brand-600/40" />
          <PointField
            letter="A"
            tone="brand"
            label={t.booking.pickup}
            placeholder={t.booking.pickupPh}
            value={pickup}
            active={picking === "pickup"}
            scope="sylhet"
            onPickMap={() => setPicking(picking === "pickup" ? null : "pickup")}
            onSelect={(p) => {
              setPickupFromGps(false);
              setPickup(p);
            }}
            onClear={() => {
              setPickupFromGps(false);
              setPickup(null);
            }}
            onUseCurrent={useCurrentLocation}
          />
          <PointField
            letter="B"
            tone="dark"
            label={t.booking.destination}
            placeholder={nationwide ? t.vehicles.nationwide : t.booking.destinationPh}
            value={destination}
            active={picking === "destination"}
            scope={nationwide ? "bd" : "sylhet"}
            onPickMap={() => setPicking(picking === "destination" ? null : "destination")}
            onSelect={setDestination}
            onClear={() => setDestination(null)}
          />
        </div>

        <button type="button" onClick={useCurrentLocation} disabled={locating} className="mt-3 inline-flex items-center gap-2 rounded-full px-1 py-1 text-sm font-semibold text-brand-700 hover:text-brand-900 disabled:opacity-60">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <circle cx="12" cy="12" r="3.5" />
            <path d="M12 2v3m0 14v3M2 12h3m14 0h3" strokeLinecap="round" />
          </svg>
          {locating ? t.booking.locating : t.booking.useCurrent}
        </button>
        {userLoc && pickupFromGps && pickup && (
          <p className="mt-1 text-xs text-muted">
            {t.booking.dragHint}
            {userLoc.accuracy > 0 && ` · ${t.booking.accuracy} ${num(Math.round(userLoc.accuracy))} ${t.booking.m}`}
          </p>
        )}
        {gpsNote && <p className="mt-2 rounded-xl bg-tea/30 px-3 py-2 text-xs font-medium text-brand-950">{gpsNote}</p>}
      </div>

      <div className="relative border-y border-line">
        <MapPicker
          pickup={pickup}
          destination={destination}
          polyline={estimate?.polyline ?? null}
          onPick={onMapPick}
          onDrag={onPinDrag}
          user={userLoc}
          onLocate={useCurrentLocation}
          locateLabel={t.booking.recenter}
          className="h-64 w-full sm:h-72"
        />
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
            {estimate.isIntercity && (
              <p className="rounded-xl bg-mint px-3 py-2 text-sm font-semibold text-brand-900">
                {t.vehicles.intercity} {locale === "bn" ? estimate.dropoffDistrict.bn : estimate.dropoffDistrict.en}
              </p>
            )}
            {selected && !selected.available && (
              <p className="rounded-xl bg-surface px-3 py-2 text-sm text-ink">{selected.reason === "OUTSIDE_COVERAGE" ? `${vName(vehicle)}: ${t.vehicles.outside}` : t.vehicles.notConfigured}</p>
            )}
            <dl className="grid grid-cols-3 gap-2 text-center">
              <Stat label={t.booking.distance} value={`${num(km!)} ${t.booking.km}`} />
              <Stat label={t.booking.time} value={time!} />
              <Stat label={`${t.booking.fare} · ${vName(vehicle)}`} value={selectedOk ? formatBDT(selectedOk.fare.totalPoisha, locale) : "—"} highlight />
            </dl>

            {selectedOk && (
              <>
                <button type="button" onClick={() => setShowBreakdown((s) => !s)} className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline" aria-expanded={showBreakdown}>
                  {t.booking.breakdown}
                </button>
                {showBreakdown && (
                  <ul className="space-y-1 rounded-xl bg-surface p-3 text-sm">
                    {selectedOk.fare.lines.map((l) => (
                      <li key={l.code} className="flex justify-between">
                        <span className="text-ink">{t.fareLines[l.code] ?? l.label}</span>
                        <span className="font-medium tabular-nums">{l.amountPoisha < 0 ? "−" : ""}{formatBDT(Math.abs(l.amountPoisha), locale)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {selectedOk.isDemoFare && <p className="rounded-xl bg-tea/30 px-3 py-2 text-xs font-medium text-brand-950">{t.booking.demoFare}</p>}
                <p className="text-xs text-muted">{t.booking.estimateNote}</p>

                <fieldset>
                  <legend className="mb-2 text-sm font-semibold text-charcoal">{t.booking.payment}</legend>
                  <div className="grid grid-cols-3 gap-2">
                    {(["CASH", "BKASH", "SSLCOMMERZ"] as const).map((m) => {
                      const on = payAvailable[m];
                      return (
                        <label key={m} className={`flex flex-col items-center justify-center rounded-xl border-2 px-2 py-2.5 text-center text-xs font-semibold transition sm:text-sm ${!on ? "cursor-not-allowed border-line text-muted opacity-60" : method === m ? "cursor-pointer border-brand-700 bg-mint text-brand-900" : "cursor-pointer border-line text-ink hover:border-brand-600/40"}`}>
                          <input type="radio" name="payment" value={m} checked={method === m} disabled={!on} onChange={() => setMethod(m)} className="sr-only" />
                          {m === "CASH" ? t.booking.cash : m === "BKASH" ? t.booking.bkash : t.payment.sslcz}
                          {!on && <span className="mt-0.5 text-[0.65rem] font-medium">{t.payment.comingSoon}</span>}
                        </label>
                      );
                    })}
                  </div>
                  {method !== "CASH" && <p className="mt-2 text-xs text-muted">{t.payment.afterTrip}</p>}
                </fieldset>
              </>
            )}
          </>
        )}

        {nidStep && <NidForm me={nidStep} onSaved={createBooking} onError={setError} />}

        {booking ? (
          <div className="rounded-xl bg-mint p-4 text-sm text-brand-950">
            <p className="font-bold">{booking.code} · {vName(booking.vehicleType ?? vehicle)}</p>
            {booking.scheduledFor ? (
              <p>
                {t.prebook.confirmed} {num(new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" }).format(new Date(booking.scheduledFor)))} ({t.prebook.tz})
              </p>
            ) : (
              <p>{t.status[booking.status] ?? booking.status}</p>
            )}
            <a href={`/rides/${booking.id}`} className="mt-2 inline-block font-bold text-brand-800 underline">
              {locale === "bn" ? "রাইড দেখুন →" : "View ride →"}
            </a>
          </div>
        ) : (
          !nidStep && (
            <button
              type="button"
              onClick={findRide}
              disabled={!selectedOk || submitting}
              className="w-full rounded-2xl bg-brand-800 px-5 py-4 text-base font-bold text-white shadow-[var(--shadow-card)] transition hover:bg-brand-900 disabled:cursor-not-allowed disabled:bg-brand-800/40"
            >
              {submitting ? "…" : selectedOk ? `${scheduled ? t.prebook.cta : t.vehicles.book} ${vName(vehicle)} · ${formatBDT(selectedOk.fare.totalPoisha, locale)}` : t.booking.findCng}
            </button>
          )
        )}
      </div>
    </div>
  );
}

/** Collects the customer's voter ID (NID) before a Noah / Hiace booking. Shows the verified phone. */
function NidForm({ me, onSaved, onError }: { me: CustomerMe; onSaved: () => Promise<void>; onError: (m: string | null) => void }) {
  const { t, num } = useI18n();
  const [nid, setNid] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const valid = normaliseNid(nid) !== null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
    if (!valid) return onError(t.nid.invalid);
    setBusy(true);
    try {
      await api("/api/customers/me/nid", { method: "PUT", body: { nidNumber: nid, consent: true } });
      await onSaved();
    } catch (err) {
      onError(err instanceof ApiError ? err.message : t.common.error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border-2 border-brand-700/30 bg-surface p-4">
      <h3 className="font-bold text-charcoal">{t.nid.title}</h3>
      <p className="text-sm text-ink">{t.nid.why}</p>
      <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2.5 text-sm">
        <span className="font-medium text-muted">{t.nid.phone}</span>
        <span className="font-semibold tabular-nums text-charcoal">
          {num(me.phoneMasked)} {me.phoneVerified && <span className="ml-1 rounded-full bg-mint px-2 py-0.5 text-xs text-brand-900">✓ {t.nid.verified}</span>}
        </span>
      </div>
      <label className="block">
        <span className="text-sm font-semibold text-ink">{t.nid.label}</span>
        <input inputMode="numeric" autoComplete="off" value={nid} onChange={(e) => setNid(e.target.value)} placeholder={t.nid.placeholder} maxLength={24} className="mt-1 w-full rounded-xl border-2 border-line bg-white px-3 py-3 text-[16px] tracking-wider outline-none focus:border-emerald-accent" required />
      </label>
      <p className="text-xs text-muted">{t.nid.formatOnly}</p>
      <label className="flex items-start gap-3 text-sm text-ink">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-brand-700" />
        {t.nid.consent}
      </label>
      <button disabled={busy || !valid || !consent} className="w-full rounded-2xl bg-brand-800 py-3.5 font-bold text-white hover:bg-brand-900 disabled:opacity-50">{busy ? "…" : t.nid.save}</button>
    </form>
  );
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`rounded-xl px-2 py-3 ${highlight ? "bg-brand-800 text-white" : "bg-surface"}`}>
      <dt className={`truncate text-[0.7rem] font-medium uppercase tracking-wide ${highlight ? "text-white/75" : "text-muted"}`}>{label}</dt>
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
  scope: "sylhet" | "bd";
  onPickMap: () => void;
  onSelect: (p: RoutePoint) => void;
  onClear: () => void;
  onUseCurrent?: () => void;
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
        {props.value ? <p className="truncate text-sm font-semibold text-charcoal">{props.value.label}</p> : <PlaceSearch id={id} placeholder={props.placeholder} onSelect={props.onSelect} scope={props.scope} onUseCurrent={props.onUseCurrent} />}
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
