"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatBDT, VEHICLES } from "@sylhet-ride/core";
import { fill, useApp } from "@/i18n/app-dictionary";
import { api, apiBlobUrl, ApiError, type RideView } from "@/lib/api";
import { AppShell, Badge, btnPrimary, btnSecondary, Card, ErrorNote, fmtDhaka, inputCls, Spinner, statusTone, useSession } from "./AppShell";

const MapPicker = dynamic(() => import("./MapPicker"), { ssr: false, loading: () => <div className="h-72 w-full animate-pulse bg-mint/60" /> });

const LIVE = ["SEARCHING", "DRIVER_ASSIGNED", "DRIVER_ACCEPTED", "DRIVER_ARRIVING", "DRIVER_ARRIVED", "TRIP_STARTED"];
const DRIVER_LIVE = ["DRIVER_ACCEPTED", "DRIVER_ARRIVING", "DRIVER_ARRIVED", "TRIP_STARTED"];
const CANCELLABLE = ["SCHEDULED", "SEARCHING", "DRIVER_ASSIGNED", "DRIVER_ACCEPTED", "DRIVER_ARRIVING", "DRIVER_ARRIVED"];

export function RideTracker({ id, paymentResult }: { id: string; paymentResult: string | null }) {
  const { user, state } = useSession("CUSTOMER");
  const { a, t, locale, num } = useApp();
  const [ride, setRide] = useState<RideView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [modal, setModal] = useState<null | "cancel" | "sos">(null);
  const [notice, setNotice] = useState<string | null>(paymentResult ? a.ride.paymentResult[paymentResult] ?? null : null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    try {
      setRide(await api<RideView>(`/api/bookings/${id}`));
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setNotFound(true);
      else setError(err instanceof ApiError ? err.message : t.common.error);
    }
  }, [id, t.common.error]);

  // Polling works on every phone and weak network; faster while a driver is on the way.
  useEffect(() => {
    if (state !== "ready") return;
    load();
  }, [state, load]);
  const status = ride?.status;
  const payStatus = ride?.payment?.status;
  useEffect(() => {
    if (state !== "ready" || !status) return;
    const pendingPay = status === "TRIP_COMPLETED" && (payStatus === "INITIATED" || payStatus === "AWAITING_CASH");
    const every = LIVE.includes(status) ? 4000 : status === "SCHEDULED" ? 30000 : pendingPay ? 8000 : 0;
    if (!every) return;
    const h = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, every);
    return () => clearInterval(h);
  }, [state, status, payStatus, load]);
  useEffect(() => {
    const h = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(h);
  }, []);

  // Driver photo (only while the ride is live).
  const hasDriver = Boolean(ride?.driver) && DRIVER_LIVE.includes(status ?? "");
  useEffect(() => {
    if (!hasDriver) return;
    let url: string | null = null;
    apiBlobUrl(`/api/bookings/${id}/driver-photo`)
      .then((u) => {
        url = u;
        setPhoto(u);
      })
      .catch(() => setPhoto(null));
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [hasDriver, id]);

  if (state === "wrong-role")
    return (
      <AppShell user={user}>
        <Card>{a.ride.notFound}</Card>
      </AppShell>
    );
  if (notFound)
    return (
      <AppShell user={user}>
        <Card>
          <p>{a.ride.notFound}</p>
          <a href="/account" className="mt-3 inline-block font-semibold text-brand-700">{a.nav.account} →</a>
        </Card>
      </AppShell>
    );
  if (!ride)
    return (
      <AppShell user={user}>
        <ErrorNote message={error} />
        <Spinner label={a.common.loading} />
      </AppShell>
    );

  const vName = locale === "bn" ? VEHICLES[ride.vehicleType].bn : VEHICLES[ride.vehicleType].en;
  const headline =
    ride.status === "SCHEDULED" ? a.ride.scheduled
    : ride.status === "SEARCHING" || ride.status === "DRIVER_ASSIGNED" ? a.ride.searching
    : ride.status === "DRIVER_ACCEPTED" || ride.status === "DRIVER_ARRIVING" ? a.ride.driverOnWay
    : ride.status === "DRIVER_ARRIVED" ? a.ride.driverArrived
    : ride.status === "TRIP_STARTED" ? a.ride.onTrip
    : ride.status === "TRIP_COMPLETED" ? a.ride.completed
    : a.ride.cancelled;
  const secsLeft = Math.max(0, Math.round((new Date(ride.requestExpiresAt).getTime() - now) / 1000));
  const fare = ride.finalFarePoisha ?? ride.estimatedFarePoisha;
  const driverLoc = ride.driver?.location ?? null;

  return (
    <AppShell user={user}>
      {notice && (
        <p className="mb-4 rounded-xl bg-mint p-3 text-sm font-semibold text-brand-950" role="status">
          {notice}
        </p>
      )}
      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-5">
          <Card className="!p-0 overflow-hidden">
            <MapPicker pickup={ride.pickup} destination={ride.dropoff} driver={driverLoc} polyline={null} className="h-72 w-full sm:h-96" />
          </Card>
          <Card>
            <h2 className="font-bold text-charcoal">{a.ride.timeline}</h2>
            <Timeline ride={ride} />
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold tracking-wide text-muted uppercase">
                  {a.ride.ref} {ride.code} · {vName}
                </p>
                <h1 className="mt-1 text-xl font-extrabold text-charcoal">{headline}</h1>
              </div>
              <Badge tone={statusTone(ride.status)}>{t.status[ride.status] ?? ride.status}</Badge>
            </div>

            {ride.status === "SCHEDULED" && <p className="mt-2 text-sm text-muted">{fmtDhaka(ride.scheduledFor, locale)} · {t.prebook.tz}</p>}

            {ride.status === "SEARCHING" && (
              <div className="mt-4">
                <div className="h-1.5 overflow-hidden rounded-full bg-mint">
                  <div className="h-full w-full animate-pulse rounded-full bg-emerald-accent" />
                </div>
                <p className="mt-3 text-sm text-muted">{a.ride.searchingHint}</p>
                <p className="mt-1 text-sm font-semibold text-ink">
                  {a.ride.expiresIn}: {num(Math.floor(secsLeft / 60))}:{num(String(secsLeft % 60).padStart(2, "0"))}
                </p>
              </div>
            )}

            {ride.startPin && DRIVER_LIVE.includes(ride.status) && ride.status !== "TRIP_STARTED" && (
              <div className="mt-4 rounded-2xl bg-brand-950 p-4 text-white">
                <p className="text-xs font-semibold tracking-wide text-tea uppercase">{a.ride.pin}</p>
                <p className="mt-1 text-4xl font-extrabold tracking-[0.4em]">{num(ride.startPin)}</p>
                <p className="mt-2 text-xs text-white/70">{a.ride.pinHint}</p>
              </div>
            )}

            {ride.driver && DRIVER_LIVE.includes(ride.status) && (
              <div className="mt-4 flex items-center gap-4 rounded-2xl border border-line p-4">
                {photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photo} alt={a.ride.driverPhotoAlt} className="size-16 rounded-full object-cover" />
                ) : (
                  <div className="grid size-16 place-items-center rounded-full bg-mint text-2xl font-extrabold text-brand-800">{(ride.driver.name ?? "?").slice(0, 1)}</div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-charcoal">{ride.driver.name ?? "—"}</p>
                  <p className="text-sm text-muted">
                    {ride.driver.ratingCount > 0 ? `★ ${num(Number(ride.driver.ratingAvg ?? 0).toFixed(1))} · ${num(ride.driver.ratingCount)} ${a.ride.rating}` : a.ride.newDriver}
                  </p>
                  {ride.driver.vehicle && (
                    <p className="mt-1 inline-block rounded-lg bg-surface px-2 py-1 font-mono text-sm font-bold text-charcoal">
                      {ride.driver.vehicle.registrationNumber}
                      {ride.driver.vehicle.colour ? ` · ${ride.driver.vehicle.colour}` : ""}
                      {ride.driver.vehicle.model ? ` · ${ride.driver.vehicle.model}` : ""}
                    </p>
                  )}
                  {driverLoc && (
                    <p className="mt-1 text-xs text-muted">
                      {a.ride.lastSeen}: {num(Math.max(0, Math.round((now - new Date(driverLoc.updatedAt).getTime()) / 1000)))} {a.ride.secondsAgo}
                    </p>
                  )}
                </div>
                {ride.driver.phone && (
                  <a href={`tel:${ride.driver.phone}`} className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-800 text-white" aria-label={a.ride.callDriver} title={a.ride.callDriver}>
                    <PhoneIcon />
                  </a>
                )}
              </div>
            )}

            <dl className="mt-4 space-y-2 text-sm">
              <Row label={a.ride.from} value={ride.pickup.address ?? `${ride.pickup.lat.toFixed(4)}, ${ride.pickup.lng.toFixed(4)}`} />
              <Row label={a.ride.to} value={ride.dropoff.address ?? `${ride.dropoff.lat.toFixed(4)}, ${ride.dropoff.lng.toFixed(4)}`} />
              <Row label={ride.finalFarePoisha != null ? a.ride.finalFare : a.ride.estimated} value={formatBDT(fare, locale)} bold />
              <Row label={a.ride.payment} value={`${a.pay[ride.paymentMethod] ?? ride.paymentMethod}${ride.payment ? ` · ${ride.payment.status === "PAID" || ride.payment.status === "CASH_CONFIRMED" ? a.ride.paid : ""}` : ""}`} />
            </dl>

            <ErrorNote message={error} />

            {DRIVER_LIVE.includes(ride.status) && (
              <div className="mt-4 grid grid-cols-2 gap-3">
                <ShareButton rideId={ride.id} />
                <button type="button" onClick={() => setModal("sos")} className="rounded-2xl bg-red-600 px-4 py-3 font-extrabold text-white hover:bg-red-700">
                  {a.ride.sos}
                </button>
              </div>
            )}
            {CANCELLABLE.includes(ride.status) && (
              <button type="button" onClick={() => setModal("cancel")} className={`${btnSecondary} mt-3 w-full`}>
                {a.ride.cancelRide}
              </button>
            )}
          </Card>

          {ride.status === "TRIP_COMPLETED" && <PayCard ride={ride} onError={setError} />}
          {ride.status === "TRIP_COMPLETED" && <RateCard ride={ride} onDone={load} />}
          {ride.status === "CANCELLED" && ride.cancelReason && (
            <Card>
              <p className="text-sm text-muted">{ride.cancelReason}</p>
            </Card>
          )}
          {ride.status === "TRIP_COMPLETED" && (
            <a href={`/rides/${ride.id}/receipt`} className={`${btnSecondary} block text-center`}>
              {locale === "bn" ? "রসিদ দেখুন / PDF" : "View receipt / PDF"}
            </a>
          )}
          {["TRIP_COMPLETED", "CANCELLED"].includes(ride.status) && (
            <a href={`/account?tab=support&ref=${ride.code}`} className="block text-center text-sm font-semibold text-brand-700">
              {a.ride.report} →
            </a>
          )}
        </div>
      </div>

      {modal === "cancel" && <CancelModal ride={ride} onClose={() => setModal(null)} onDone={(r) => { setRide(r); setModal(null); }} />}
      {modal === "sos" && <SosModal ride={ride} onClose={() => setModal(null)} onResult={(m) => setNotice(m)} />}
    </AppShell>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className={`text-right ${bold ? "text-base font-extrabold text-charcoal" : "font-medium text-ink"}`}>{value}</dd>
    </div>
  );
}

function Timeline({ ride }: { ride: RideView }) {
  const { a, locale } = useApp();
  const steps: [string, string | null][] = [
    [a.ride.steps.requested, ride.createdAt],
    [a.ride.steps.accepted, ride.acceptedAt],
    [a.ride.steps.arrived, ride.arrivedAt],
    [a.ride.steps.started, ride.startedAt],
    [a.ride.steps.completed, ride.completedAt],
  ];
  return (
    <ol className="mt-3 space-y-3">
      {steps.map(([label, at]) => (
        <li key={label} className="flex items-center gap-3 text-sm">
          <span className={`size-3 rounded-full ${at ? "bg-emerald-accent" : "bg-line"}`} />
          <span className={at ? "font-semibold text-charcoal" : "text-muted"}>{label}</span>
          {at && <span className="ml-auto text-xs text-muted">{fmtDhaka(at, locale)}</span>}
        </li>
      ))}
      {ride.cancelledAt && (
        <li className="flex items-center gap-3 text-sm">
          <span className="size-3 rounded-full bg-red-500" />
          <span className="font-semibold text-red-800">{a.ride.cancelled}</span>
          <span className="ml-auto text-xs text-muted">{fmtDhaka(ride.cancelledAt, locale)}</span>
        </li>
      )}
    </ol>
  );
}

function ShareButton({ rideId }: { rideId: string }) {
  const { a } = useApp();
  const [msg, setMsg] = useState<string | null>(null);
  const share = async () => {
    try {
      const { token } = await api<{ token: string }>(`/api/bookings/${rideId}/share`, { method: "POST" });
      const url = `${window.location.origin}/share/${token}`;
      if (navigator.share) {
        await navigator.share({ title: "Sylhet Ride", text: a.ride.shareText, url }).catch(() => undefined);
      } else {
        await navigator.clipboard.writeText(`${a.ride.shareText} ${url}`);
        setMsg(a.ride.shareCopied);
      }
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : "—");
    }
  };
  return (
    <div>
      <button type="button" onClick={share} className={`${btnPrimary} w-full`}>
        {a.ride.share}
      </button>
      {msg && <p className="mt-2 text-xs text-muted">{msg}</p>}
    </div>
  );
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  const { a } = useApp();
  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-black/50 p-0 sm:place-items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="w-full max-w-md rounded-t-3xl bg-white p-6 sm:rounded-3xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-charcoal">{title}</h2>
          <button type="button" onClick={onClose} className="rounded-full px-3 py-1 text-sm font-semibold text-muted hover:bg-surface">
            {a.common.close}
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

function CancelModal({ ride, onClose, onDone }: { ride: RideView; onClose: () => void; onDone: (r: RideView) => void }) {
  const { a, t } = useApp();
  const [reason, setReason] = useState(a.ride.cancelReasons[0]!);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      onDone(await api<RideView>(`/api/bookings/${ride.id}/cancel`, { body: { reason } }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.common.error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={a.ride.cancelRide} onClose={onClose}>
      <p className="text-sm font-semibold text-ink">{a.ride.cancelReason}</p>
      <div className="mt-2 space-y-2">
        {a.ride.cancelReasons.map((r) => (
          <label key={r} className="flex items-center gap-3 rounded-xl border border-line p-3 text-sm">
            <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} className="accent-brand-700" />
            {r}
          </label>
        ))}
      </div>
      <ErrorNote message={error} />
      <button type="button" disabled={busy} onClick={submit} className="mt-4 w-full rounded-2xl bg-red-600 py-3 font-bold text-white disabled:opacity-50">
        {busy ? "…" : a.ride.cancelConfirm}
      </button>
    </Modal>
  );
}

function SosModal({ ride, onClose, onResult }: { ride: RideView; onClose: () => void; onResult: (m: string) => void }) {
  const { a, t, num } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    setBusy(true);
    setError(null);
    const pos = await new Promise<GeolocationPosition | null>((ok) => {
      if (!navigator.geolocation) return ok(null);
      navigator.geolocation.getCurrentPosition(ok, () => ok(null), { enableHighAccuracy: true, timeout: 6000 });
    });
    try {
      const r = await api<{ contacts: number; smsSent: number }>(`/api/bookings/${ride.id}/sos`, { body: pos ? { lat: pos.coords.latitude, lng: pos.coords.longitude } : {} });
      onResult(`${a.ride.sosSent} ${r.contacts === 0 ? a.ride.sosNoContacts : fill(a.ride.sosContacts, { sent: num(r.smsSent), total: num(r.contacts) })}`);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.common.error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={a.ride.sosTitle} onClose={onClose}>
      <a href="tel:999" className="block rounded-2xl bg-red-600 py-4 text-center text-xl font-extrabold text-white">
        {a.ride.call999}
      </a>
      <p className="mt-4 text-sm text-ink">{a.ride.sosBody}</p>
      <ErrorNote message={error} />
      <button type="button" disabled={busy} onClick={send} className={`${btnSecondary} mt-4 w-full !border-red-300 !text-red-700`}>
        {busy ? "…" : a.ride.sosConfirm}
      </button>
    </Modal>
  );
}

function PayCard({ ride, onError }: { ride: RideView; onError: (m: string | null) => void }) {
  const { a, t } = useApp();
  const [busy, setBusy] = useState(false);
  const p = ride.payment;
  if (!p) return null;
  const done = p.status === "PAID" || p.status === "CASH_CONFIRMED";
  const pay = async () => {
    setBusy(true);
    onError(null);
    try {
      if (ride.paymentMethod === "BKASH") {
        const r = await api<{ bkashURL: string }>("/api/payments/bkash/create", { body: { bookingId: ride.id } });
        window.location.href = r.bkashURL;
      } else {
        const r = await api<{ gatewayUrl: string }>("/api/payments/sslcommerz/create", { body: { bookingId: ride.id } });
        window.location.href = r.gatewayUrl;
      }
    } catch (err) {
      onError(err instanceof ApiError ? err.message : t.common.error);
      setBusy(false);
    }
  };
  return (
    <Card>
      <h2 className="font-bold text-charcoal">{a.ride.payment}</h2>
      {done ? (
        <p className="mt-2 text-sm font-semibold text-brand-800">✓ {p.status === "CASH_CONFIRMED" ? a.ride.cashConfirmed : a.ride.paid}</p>
      ) : ride.paymentMethod === "CASH" ? (
        <p className="mt-2 text-sm text-ink">{a.ride.payCash}</p>
      ) : (
        <button type="button" disabled={busy} onClick={pay} className={`${btnPrimary} mt-3 w-full ${ride.paymentMethod === "BKASH" ? "!bg-[#e2136e] hover:!brightness-95" : ""}`}>
          {busy ? "…" : ride.paymentMethod === "BKASH" ? a.ride.payBkash : a.ride.payOnline}
        </button>
      )}
    </Card>
  );
}

function RateCard({ ride, onDone }: { ride: RideView; onDone: () => void }) {
  const { a, t, num } = useApp();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sent = useRef(false);
  if (!ride.driver) return null;
  if (ride.myRating) {
    return (
      <Card>
        <p className="text-sm font-semibold text-brand-800">
          {a.ride.rateThanks} {"★".repeat(ride.myRating)} ({num(ride.myRating)}/{num(5)})
        </p>
      </Card>
    );
  }
  const submit = async () => {
    if (!rating || sent.current) return;
    setBusy(true);
    setError(null);
    try {
      sent.current = true;
      await api(`/api/bookings/${ride.id}/review`, { body: { rating, comment: comment.trim() || undefined } });
      onDone();
    } catch (err) {
      sent.current = false;
      setError(err instanceof ApiError ? err.message : t.common.error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <h2 className="font-bold text-charcoal">{a.ride.rateTitle}</h2>
      <div className="mt-3 flex gap-1" role="radiogroup">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n}`} onClick={() => setRating(n)} className={`text-4xl leading-none ${n <= rating ? "text-amber-400" : "text-line"}`}>
            ★
          </button>
        ))}
      </div>
      <label className="mt-3 block text-sm font-semibold text-ink">
        {a.ride.rateComment}
        <textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} rows={2} className={inputCls} />
      </label>
      <ErrorNote message={error} />
      <button type="button" disabled={!rating || busy} onClick={submit} className={`${btnPrimary} mt-3 w-full`}>
        {busy ? "…" : a.common.send}
      </button>
    </Card>
  );
}

export function PhoneIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
    </svg>
  );
}
