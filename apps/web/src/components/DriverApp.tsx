"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatBDT, VEHICLES, VEHICLE_TYPES } from "@sylhet-ride/core";
import { useApp } from "@/i18n/app-dictionary";
import { api, ApiError, fileToUpload, type DriverRideView, type VehicleTypeCode } from "@/lib/api";
import { AppShell, Badge, btnPrimary, btnSecondary, Card, ErrorNote, fmtDhaka, inputCls, Spinner, statusTone, useSession } from "./AppShell";
import { PhoneIcon } from "./RideTracker";

interface DriverDoc { id: string; type: string; reviewStatus: string; reviewNote: string | null; expiresAt: string | null; uploadedAt: string }
interface DriverMe {
  id: string;
  name: string | null;
  phone: string;
  status: string;
  isOnline: boolean;
  dateOfBirth: string | null;
  operatingArea: string | null;
  licenceExpiresAt: string | null;
  consentGivenAt: string | null;
  nid: string | null;
  licence: string | null;
  ratingAvg: string | number | null;
  ratingCount: number;
  canGoOnline: boolean;
  requiredDocuments: string[];
  documents: DriverDoc[];
  vehicle: { id: string; type: VehicleTypeCode; registrationNumber: string; model: string | null; year: number | null; colour: string | null; seats: number | null } | null;
  lastReview: { toStatus: string; note: string | null; createdAt: string } | null;
}

export function DriverApp() {
  const { user, state } = useSession("DRIVER");
  const { a } = useApp();
  const [me, setMe] = useState<DriverMe | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setMe(await api<DriverMe>("/api/driver/me"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Error");
    }
  }, []);
  useEffect(() => {
    if (state === "ready") load();
  }, [state, load]);

  if (state === "wrong-role")
    return (
      <AppShell user={user}>
        <Card>{user?.role === "ADMIN" ? <a href="/admin" className="font-bold text-brand-700">{a.nav.admin} →</a> : a.driver.notDriver}</Card>
      </AppShell>
    );
  if (!me)
    return (
      <AppShell user={user}>
        <ErrorNote message={error} />
        <Spinner label={a.common.loading} />
      </AppShell>
    );

  const approved = me.status === "APPROVED";
  return (
    <AppShell user={user}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-charcoal">{a.driver.title}</h1>
        <Badge tone={statusTone(me.status)}>{a.driver.status[me.status] ?? me.status}</Badge>
      </div>
      {me.lastReview?.note && !approved && me.lastReview.toStatus !== "SUBMITTED" && (
        <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          <b>{a.driver.reviewNote}:</b> {me.lastReview.note}
        </p>
      )}
      <div className="mt-5">{approved ? <Dashboard me={me} reload={load} /> : <Onboarding me={me} reload={load} />}</div>
    </AppShell>
  );
}

// ───────────────────────────── Onboarding ─────────────────────────────

const OPTIONAL_DOCS = ["INSURANCE", "RIDE_SHARING_ENLISTMENT"];
const DOCS_WITH_EXPIRY = ["DRIVING_LICENCE", "FITNESS_CERTIFICATE", "TAX_TOKEN", "ROUTE_PERMIT", "INSURANCE", "RIDE_SHARING_ENLISTMENT"];

function Onboarding({ me, reload }: { me: DriverMe; reload: () => Promise<void> }) {
  const { a } = useApp();
  const editable = ["DRAFT", "MORE_INFO_REQUIRED", "REJECTED"].includes(me.status);
  const profileDone = Boolean(me.vehicle && me.nid && me.licence && me.dateOfBirth);
  const [step, setStep] = useState(profileDone ? 1 : 0);

  if (!editable) {
    return (
      <Card>
        <p className="text-lg font-bold text-charcoal">{a.driver.submitted}</p>
        <DocList me={me} reload={reload} readOnly />
      </Card>
    );
  }
  return (
    <div className="space-y-5">
      <ol className="flex gap-2">
        {a.driver.steps.map((label, i) => (
          <li key={label} className="flex-1">
            <button type="button" disabled={i > 0 && !profileDone} onClick={() => setStep(i)} className={`w-full rounded-xl px-2 py-2 text-sm font-bold ${step === i ? "bg-brand-800 text-white" : "bg-white text-ink shadow-[var(--shadow-card)] disabled:opacity-50"}`}>
              {i + 1}. {label}
            </button>
          </li>
        ))}
      </ol>
      {step === 0 && <ProfileForm me={me} onSaved={async () => { await reload(); setStep(1); }} />}
      {step === 1 && (
        <Card>
          <p className="text-sm text-muted">{a.driver.docsIntro}</p>
          <DocList me={me} reload={reload} />
          <button type="button" onClick={() => setStep(2)} className={`${btnPrimary} mt-5 w-full`}>{a.driver.saveContinue}</button>
        </Card>
      )}
      {step === 2 && <SubmitStep me={me} reload={reload} />}
    </div>
  );
}

const toDateInput = (d: string | null) => (d ? d.slice(0, 10) : "");

function ProfileForm({ me, onSaved }: { me: DriverMe; onSaved: () => Promise<void> }) {
  const { a, t, locale } = useApp();
  const [f, setF] = useState({
    name: me.name ?? "",
    dateOfBirth: toDateInput(me.dateOfBirth),
    operatingArea: me.operatingArea ?? "",
    nidNumber: "",
    licenceNumber: "",
    licenceExpiresAt: toDateInput(me.licenceExpiresAt),
    type: (me.vehicle?.type ?? "CNG") as VehicleTypeCode,
    registrationNumber: me.vehicle?.registrationNumber ?? "",
    model: me.vehicle?.model ?? "",
    year: me.vehicle?.year ? String(me.vehicle.year) : "",
    colour: me.vehicle?.colour ?? "",
    seats: me.vehicle?.seats ? String(me.vehicle.seats) : String(VEHICLES[(me.vehicle?.type ?? "CNG") as VehicleTypeCode].seats),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/driver/me/profile", {
        method: "PUT",
        body: {
          name: f.name,
          dateOfBirth: f.dateOfBirth,
          operatingArea: f.operatingArea,
          nidNumber: f.nidNumber.trim() || undefined,
          licenceNumber: f.licenceNumber.trim() || undefined,
          licenceExpiresAt: f.licenceExpiresAt,
          vehicle: { type: f.type, registrationNumber: f.registrationNumber, model: f.model.trim() || undefined, year: f.year ? Number(f.year) : undefined, colour: f.colour.trim() || undefined, seats: f.seats ? Number(f.seats) : undefined },
        },
      });
      await onSaved();
    } catch (err) {
      const details = err instanceof ApiError && err.details && typeof err.details === "object" ? Object.values(err.details as Record<string, string[]>).flat().join(" ") : "";
      setError(err instanceof ApiError ? `${err.message} ${details}`.trim() : t.common.error);
    } finally {
      setBusy(false);
    }
  };
  const field = (label: string, el: React.ReactNode) => (
    <label className="block text-sm font-semibold text-ink">
      {label}
      {el}
    </label>
  );
  return (
    <form onSubmit={submit} className="grid gap-5 md:grid-cols-2">
      <Card className="space-y-3">
        <h2 className="font-bold">{a.driver.personal}</h2>
        {field(a.driver.fullName, <input required minLength={2} value={f.name} onChange={set("name")} className={inputCls} />)}
        {field(a.driver.dob, <input required type="date" value={f.dateOfBirth} onChange={set("dateOfBirth")} className={inputCls} />)}
        {field(a.driver.area, <input required value={f.operatingArea} onChange={set("operatingArea")} placeholder="Sylhet Sadar, Beanibazar…" className={inputCls} />)}
        {field(`${a.driver.nid}${me.nid ? ` (${a.driver.nidOnFile}: ${me.nid})` : ""}`, <input inputMode="numeric" required={!me.nid} value={f.nidNumber} onChange={set("nidNumber")} placeholder="10 / 13 / 17" className={inputCls} />)}
        {field(`${a.driver.licence}${me.licence ? ` (${a.driver.nidOnFile}: ${me.licence})` : ""}`, <input required={!me.licence} value={f.licenceNumber} onChange={set("licenceNumber")} className={inputCls} />)}
        {field(a.driver.licenceExpiry, <input required type="date" value={f.licenceExpiresAt} onChange={set("licenceExpiresAt")} className={inputCls} />)}
      </Card>
      <Card className="space-y-3">
        <h2 className="font-bold">{a.driver.vehicle}</h2>
        {field(
          a.driver.vehicleType,
          <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as VehicleTypeCode, seats: String(VEHICLES[e.target.value as VehicleTypeCode].seats) })} className={inputCls}>
            {VEHICLE_TYPES.map((v) => (
              <option key={v} value={v}>{locale === "bn" ? VEHICLES[v].bn : VEHICLES[v].en}</option>
            ))}
          </select>,
        )}
        {field(a.driver.reg, <input required minLength={4} value={f.registrationNumber} onChange={set("registrationNumber")} className={`${inputCls} uppercase`} />)}
        {field(a.driver.model, <input value={f.model} onChange={set("model")} placeholder={f.type === "CNG" ? "Bajaj RE" : f.type === "NOAH" ? "Toyota Noah" : ""} className={inputCls} />)}
        <div className="grid grid-cols-3 gap-3">
          {field(a.driver.year, <input type="number" min={1990} max={new Date().getFullYear()} value={f.year} onChange={set("year")} className={inputCls} />)}
          {field(a.driver.colour, <input value={f.colour} onChange={set("colour")} className={inputCls} />)}
          {field(a.driver.seats, <input type="number" min={1} max={15} value={f.seats} onChange={set("seats")} className={inputCls} />)}
        </div>
        <ErrorNote message={error} />
        <button disabled={busy} className={`${btnPrimary} w-full`}>{busy ? a.common.saving : a.driver.saveContinue}</button>
      </Card>
    </form>
  );
}

function DocList({ me, reload, readOnly }: { me: DriverMe; reload: () => Promise<void>; readOnly?: boolean }) {
  const { a } = useApp();
  const types = [...me.requiredDocuments, ...OPTIONAL_DOCS.filter((d) => !me.requiredDocuments.includes(d))];
  return (
    <ul className="mt-4 divide-y divide-line">
      {types.map((type) => (
        <DocRow key={type} type={type} required={me.requiredDocuments.includes(type)} doc={me.documents.find((d) => d.type === type) ?? null} reload={reload} readOnly={readOnly} hasVehicle={Boolean(me.vehicle)} />
      ))}
    </ul>
  );
}

function DocRow({ type, required, doc, reload, readOnly, hasVehicle }: { type: string; required: boolean; doc: DriverDoc | null; reload: () => Promise<void>; readOnly?: boolean; hasVehicle: boolean }) {
  const { a, t, locale } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expiry, setExpiry] = useState(toDateInput(doc?.expiresAt ?? null));
  const input = useRef<HTMLInputElement>(null);
  const needsExpiry = DOCS_WITH_EXPIRY.includes(type);
  const soon = doc?.expiresAt && new Date(doc.expiresAt).getTime() - Date.now() < 30 * 86_400_000;

  const upload = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const { mimeType, dataBase64 } = await fileToUpload(file);
      await api("/api/driver/me/documents", { body: { type, mimeType, dataBase64, expiresAt: needsExpiry && expiry ? expiry : undefined } });
      await reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.common.error);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  const canUpload = !readOnly && (hasVehicle || ["NID_FRONT", "NID_BACK", "DRIVING_LICENCE", "PROFILE_PHOTO"].includes(type));
  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-charcoal">
          {a.driver.docTypes[type] ?? type} <span className="text-xs font-normal text-muted">({required ? a.driver.required : a.driver.optionalDocs})</span>
        </span>
        {doc && <Badge tone={statusTone(doc.reviewStatus)}>{a.driver.docStatus[doc.reviewStatus] ?? doc.reviewStatus}</Badge>}
      </div>
      {doc?.reviewNote && <p className="mt-1 text-sm text-red-800">{doc.reviewNote}</p>}
      {doc?.expiresAt && (
        <p className={`mt-1 text-xs ${soon ? "font-bold text-amber-800" : "text-muted"}`}>
          {a.driver.expiry}: {fmtDhaka(doc.expiresAt, locale, false)} {soon ? `· ${a.driver.expiring}` : ""}
        </p>
      )}
      {canUpload && (
        <div className="mt-2 flex flex-wrap items-end gap-2">
          {needsExpiry && (
            <label className="text-xs font-semibold text-muted">
              {a.driver.expiry}
              <input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} className="mt-1 block rounded-lg border-2 border-line px-2 py-1.5 text-sm text-charcoal" />
            </label>
          )}
          <input ref={input} type="file" accept={type === "PROFILE_PHOTO" ? "image/*" : "image/*,application/pdf"} capture={type === "PROFILE_PHOTO" ? "user" : undefined} className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className="rounded-xl border-2 border-brand-700 px-4 py-2 text-sm font-bold text-brand-800 disabled:opacity-50">
            {busy ? a.driver.uploading : doc ? a.driver.replace : a.driver.upload}
          </button>
        </div>
      )}
      <ErrorNote message={error} />
    </li>
  );
}

function SubmitStep({ me, reload }: { me: DriverMe; reload: () => Promise<void> }) {
  const { a, t } = useApp();
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const missing = me.requiredDocuments.filter((d) => !me.documents.some((x) => x.type === d && x.reviewStatus !== "REJECTED"));
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("/api/driver/me/submit", { body: { consent: true } });
      await reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.common.error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="space-y-4">
      {missing.length > 0 && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          {missing.map((m) => a.driver.docTypes[m] ?? m).join(", ")}
        </p>
      )}
      <label className="flex gap-3 text-sm text-ink">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 size-5 shrink-0 accent-brand-700" />
        {a.driver.consent}
      </label>
      <ErrorNote message={error} />
      <button type="button" disabled={!consent || busy || missing.length > 0} onClick={submit} className={`${btnPrimary} w-full`}>
        {busy ? "…" : a.driver.submit}
      </button>
    </Card>
  );
}

// ───────────────────────────── Dashboard (approved drivers) ─────────────────────────────

interface Offer {
  id: string;
  code: string;
  vehicleType: VehicleTypeCode;
  dropoffDistrict: string | null;
  scheduledFor: string | null;
  tripPurpose: string | null;
  customerNote: string | null;
  pickupAddress: string | null;
  dropoffAddress: string | null;
  estimatedFarePoisha: number;
  paymentMethod: string;
  pickupDistanceMeters: number;
  tripDistanceMeters: number;
  requestExpiresAt: string;
}

/** Short two-tone alert for a new ride request (works once the driver has tapped the page). */
function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.value = 0.15;
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.22);
      o.stop(ctx.currentTime + i * 0.22 + 0.18);
    });
    setTimeout(() => ctx.close().catch(() => undefined), 800);
  } catch {
    /* no audio */
  }
}
interface Earnings { balancePoisha: number; trips: number; grossPoisha: number; commissionPoisha: number; earningsPoisha: number }
interface MyRide { id: string; code: string; status: string; pickupAddress: string | null; dropoffAddress: string | null; finalFarePoisha: number | null; estimatedFarePoisha: number; paymentMethod: string; createdAt: string }

function Dashboard({ me, reload }: { me: DriverMe; reload: () => Promise<void> }) {
  const { a, t, locale, num } = useApp();
  const [online, setOnline] = useState(me.isOnline);
  const [error, setError] = useState<string | null>(null);
  const [gps, setGps] = useState<"idle" | "ok" | "denied">("idle");
  const [offers, setOffers] = useState<Offer[]>([]);
  const [ride, setRide] = useState<DriverRideView | null>(null);
  const [toRate, setToRate] = useState<string | null>(null);
  const [earnings, setEarnings] = useState<Earnings | null>(null);
  const [rides, setRides] = useState<MyRide[]>([]);
  const seen = useRef(new Set<string>());
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const h = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(h);
  }, []);

  const fail = useCallback((err: unknown) => setError(err instanceof ApiError ? err.message : t.common.error), [t.common.error]);

  const loadStats = useCallback(() => {
    api<Earnings>("/api/driver/me/earnings").then(setEarnings).catch(() => undefined);
    api<{ items: MyRide[] }>("/api/driver/me/rides").then((r) => setRides(r.items)).catch(() => undefined);
  }, []);
  useEffect(loadStats, [loadStats]);

  const poll = useCallback(async () => {
    try {
      const act = await api<{ ride: DriverRideView | null }>("/api/driver/active");
      setRide((prev) => {
        if (prev && !act.ride && ["TRIP_STARTED", "TRIP_COMPLETED"].includes(prev.status)) setToRate(prev.id);
        return act.ride;
      });
      if (!act.ride && online) {
        const r = await api<{ items: Offer[] }>("/api/driver/offers");
        const fresh = r.items.filter((o) => !seen.current.has(o.id));
        if (fresh.length) {
          navigator.vibrate?.([200, 100, 200]);
          beep();
        }
        fresh.forEach((o) => seen.current.add(o.id));
        setOffers(r.items);
      } else setOffers([]);
    } catch {
      /* transient network errors: keep polling */
    }
  }, [online]);
  useEffect(() => {
    poll();
    const h = setInterval(() => document.visibilityState === "visible" && poll(), 5000);
    return () => clearInterval(h);
  }, [poll]);

  // Share GPS while online or on a ride. The server ignores updates that are too frequent.
  const tracking = online || Boolean(ride);
  useEffect(() => {
    if (!tracking || !navigator.geolocation) return;
    let last = 0;
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setGps("ok");
        if (Date.now() - last < 5000) return;
        last = Date.now();
        api("/api/driver/me/location", { body: { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracyM: Math.min(pos.coords.accuracy, 5000), headingDeg: pos.coords.heading != null && pos.coords.heading >= 0 ? pos.coords.heading : undefined, recordedAt: new Date(pos.timestamp).toISOString() } }).catch(() => undefined);
      },
      (err) => setGps(err.code === err.PERMISSION_DENIED ? "denied" : "idle"),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [tracking]);

  // Keep the screen awake while online so the phone doesn't stop sending location.
  useEffect(() => {
    if (!tracking || !("wakeLock" in navigator)) return;
    let lock: { release: () => Promise<void> } | null = null;
    (navigator as unknown as { wakeLock: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock
      .request("screen")
      .then((l) => (lock = l))
      .catch(() => undefined);
    return () => {
      lock?.release().catch(() => undefined);
    };
  }, [tracking]);

  const toggle = async () => {
    setError(null);
    try {
      const r = await api<{ isOnline: boolean }>("/api/driver/me/availability", { body: { online: !online } });
      setOnline(r.isOnline);
      if (!r.isOnline) setOffers([]);
    } catch (err) {
      fail(err);
    }
  };
  const accept = async (id: string) => {
    setError(null);
    try {
      setRide(await api<DriverRideView>(`/api/driver/rides/${id}/accept`, { method: "POST" }));
      setOffers([]);
    } catch (err) {
      if (err instanceof ApiError && err.code === "RIDE_NO_LONGER_AVAILABLE") setError(a.driver.taken);
      else fail(err);
      poll();
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
      <div className="space-y-5">
        <Card>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className={`text-lg font-extrabold ${online ? "text-brand-800" : "text-muted"}`}>
                <span className={`mr-2 inline-block size-3 rounded-full ${online ? "bg-emerald-accent" : "bg-line"}`} />
                {online ? a.driver.online : a.driver.offline}
              </p>
              {me.vehicle && (
                <p className="text-sm text-muted">
                  {locale === "bn" ? VEHICLES[me.vehicle.type].bn : VEHICLES[me.vehicle.type].en} · <span className="font-mono">{me.vehicle.registrationNumber}</span>
                  {me.ratingCount > 0 && ` · ★ ${num(Number(me.ratingAvg ?? 0).toFixed(1))}`}
                </p>
              )}
            </div>
            <button type="button" onClick={toggle} disabled={!me.canGoOnline || Boolean(ride)} className={online ? btnSecondary : btnPrimary}>
              {online ? a.driver.goOffline : a.driver.goOnline}
            </button>
          </div>
          {!me.canGoOnline && <p className="mt-3 text-sm text-amber-800">{a.driver.cantGoOnline}</p>}
          {online && gps !== "ok" && <p className={`mt-3 text-sm ${gps === "denied" ? "text-red-700" : "text-muted"}`}>{gps === "denied" ? a.driver.gpsDenied : a.driver.gpsNeeded}</p>}
          <ErrorNote message={error} />
        </Card>

        {ride ? (
          <ActiveRide ride={ride} onChange={(r) => { setRide(r); if (r.status === "TRIP_COMPLETED") { loadStats(); setToRate(r.id); } }} onGone={() => { setRide(null); poll(); }} />
        ) : online ? (
          <Card>
            <h2 className="font-bold">{a.driver.offers}</h2>
            {offers.length === 0 ? (
              <p className="mt-3 text-sm text-muted">{a.driver.noOffers}</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {offers.filter((o) => new Date(o.requestExpiresAt).getTime() > now).map((o) => (
                  <li key={o.id} className="rounded-2xl border-2 border-emerald-accent/40 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 text-sm">
                        <p className="truncate"><b>{a.driver.pickupIn}:</b> {o.pickupAddress ?? "—"} <span className="text-muted">({num((o.pickupDistanceMeters / 1000).toFixed(1))} {a.common.km} {a.common.away})</span></p>
                        <p className="truncate"><b>{a.ride.to}:</b> {o.dropoffAddress ?? "—"}{o.dropoffDistrict && o.dropoffDistrict !== "Sylhet" ? ` (${o.dropoffDistrict})` : ""}</p>
                        <p className="text-muted">{a.driver.trip}: ~{num((o.tripDistanceMeters / 1000).toFixed(1))} {a.common.km} · {a.pay[o.paymentMethod] ?? o.paymentMethod}</p>
                        {o.scheduledFor && <p className="text-muted">{fmtDhaka(o.scheduledFor, locale)}{o.tripPurpose ? ` · ${t.prebook.purposes[o.tripPurpose] ?? o.tripPurpose}` : ""}</p>}
                        {o.customerNote && <p className="mt-1 rounded-lg bg-surface p-2">{o.customerNote}</p>}
                      </div>
                      <p className="shrink-0 text-xl font-extrabold text-brand-900">{formatBDT(o.estimatedFarePoisha, locale)}</p>
                    </div>
                    <button type="button" onClick={() => accept(o.id)} className={`${btnPrimary} mt-3 w-full`}>
                      {a.driver.accept} · {(() => {
                        const left = Math.max(0, Math.round((new Date(o.requestExpiresAt).getTime() - now) / 1000));
                        return `${num(Math.floor(left / 60))}:${num(String(left % 60).padStart(2, "0"))}`;
                      })()}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ) : null}

        {toRate && <RatePassenger rideId={toRate} onDone={() => setToRate(null)} />}
      </div>

      <div className="space-y-5">
        {earnings && (
          <Card>
            <h2 className="font-bold">{a.driver.earnings}</h2>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <Stat label={a.driver.trips} value={num(earnings.trips)} />
              <Stat label={a.driver.earned} value={formatBDT(earnings.earningsPoisha, locale)} />
              <Stat label={a.driver.commission} value={formatBDT(earnings.commissionPoisha, locale)} />
              <Stat label={earnings.balancePoisha < 0 ? a.driver.owes : a.driver.owed} value={formatBDT(Math.abs(earnings.balancePoisha), locale)} warn={earnings.balancePoisha < 0} />
            </dl>
          </Card>
        )}
        <Card>
          <h2 className="font-bold">{a.driver.recent}</h2>
          {rides.length === 0 ? <p className="mt-3 text-sm text-muted">{a.common.none}</p> : (
            <ul className="mt-2 divide-y divide-line text-sm">
              {rides.slice(0, 15).map((r) => (
                <li key={r.id} className="flex justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{r.dropoffAddress ?? "—"}</span>
                    <span className="block text-xs text-muted">{r.code} · {fmtDhaka(r.createdAt, locale)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-bold">{formatBDT(r.finalFarePoisha ?? r.estimatedFarePoisha, locale)}</span>
                    <Badge tone={statusTone(r.status)}>{t.status[r.status] ?? r.status}</Badge>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="font-bold">{a.driver.steps[1]}</h2>
          <DocList me={me} reload={reload} />
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className={`rounded-xl p-3 ${warn ? "bg-amber-50" : "bg-surface"}`}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`mt-1 text-lg font-extrabold ${warn ? "text-amber-900" : "text-charcoal"}`}>{value}</dd>
    </div>
  );
}

function ActiveRide({ ride, onChange, onGone }: { ride: DriverRideView; onChange: (r: DriverRideView) => void; onGone: () => void }) {
  const { a, t, locale } = useApp();
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const act = async (status: string, extra: Record<string, unknown> = {}) => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<DriverRideView>(`/api/driver/rides/${ride.id}/status`, { body: { status, ...extra } });
      if (status === "CANCELLED") onGone();
      else onChange(r);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.common.error);
    } finally {
      setBusy(false);
    }
  };
  const cashReceived = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/driver/rides/${ride.id}/cash-received`, { method: "POST" });
      onGone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.common.error);
    } finally {
      setBusy(false);
    }
  };
  const fare = ride.finalFarePoisha ?? ride.estimatedFarePoisha;
  const beforeStart = ["DRIVER_ASSIGNED", "DRIVER_ACCEPTED", "DRIVER_ARRIVING", "DRIVER_ARRIVED"].includes(ride.status);

  return (
    <Card className="border-2 border-emerald-accent">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold">{a.driver.activeRide} · {ride.code}</h2>
        <Badge tone={statusTone(ride.status)}>{t.status[ride.status] ?? ride.status}</Badge>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-sm"><b>{a.driver.passenger}:</b> {ride.customer.firstName}</p>
        {ride.customer.phone && (
          <a href={`tel:${ride.customer.phone}`} className="inline-flex items-center gap-2 rounded-full bg-brand-800 px-4 py-2 text-sm font-bold text-white"><PhoneIcon /> {a.common.call}</a>
        )}
      </div>
      <dl className="mt-3 space-y-1 text-sm">
        <p><b>{a.ride.from}:</b> {ride.pickup.address ?? "—"}</p>
        <p><b>{a.ride.to}:</b> {ride.dropoff.address ?? "—"}</p>
        {ride.customerNote && <p className="rounded-lg bg-surface p-2">{ride.customerNote}</p>}
        {ride.scheduledFor && <p className="text-muted">{fmtDhaka(ride.scheduledFor, locale)}</p>}
        <p className="pt-1 text-lg font-extrabold">{formatBDT(fare, locale)} · {a.pay[ride.paymentMethod] ?? ride.paymentMethod}</p>
      </dl>
      {ride.status !== "TRIP_COMPLETED" && (
        <a href={ride.navigationUrl} target="_blank" rel="noopener noreferrer" className={`${btnSecondary} mt-3 block text-center`}>{a.driver.navigate}</a>
      )}

      <div className="mt-4 space-y-3">
        {ride.status === "DRIVER_ACCEPTED" && (
          <div className="grid grid-cols-2 gap-3">
            <button type="button" disabled={busy} onClick={() => act("DRIVER_ARRIVING")} className={btnSecondary}>{a.driver.arriving}</button>
            <button type="button" disabled={busy} onClick={() => act("DRIVER_ARRIVED")} className={btnPrimary}>{a.driver.arrived}</button>
          </div>
        )}
        {ride.status === "DRIVER_ARRIVING" && <button type="button" disabled={busy} onClick={() => act("DRIVER_ARRIVED")} className={`${btnPrimary} w-full`}>{a.driver.arrived}</button>}
        {ride.status === "DRIVER_ARRIVED" && (
          <div>
            {ride.pinRequired && (
              <label className="block text-sm font-semibold">
                {a.driver.enterPin}
                <input inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} className={`${inputCls} text-center text-2xl font-bold tracking-[0.5em]`} />
              </label>
            )}
            <button type="button" disabled={busy || (ride.pinRequired && pin.length !== 4)} onClick={() => act("TRIP_STARTED", ride.pinRequired ? { pin } : {})} className={`${btnPrimary} mt-3 w-full`}>{a.driver.start}</button>
          </div>
        )}
        {ride.status === "TRIP_STARTED" && <button type="button" disabled={busy} onClick={() => act("TRIP_COMPLETED")} className={`${btnPrimary} w-full`}>{a.driver.complete}</button>}
        {ride.status === "TRIP_COMPLETED" && ride.paymentMethod === "CASH" && ride.payment?.status === "AWAITING_CASH" && (
          <div className="rounded-2xl bg-mint p-4 text-center">
            <p className="text-sm font-semibold">{a.driver.cashDue}</p>
            <p className="text-3xl font-extrabold text-brand-900">{formatBDT(ride.payment.amountPoisha, locale)}</p>
            <button type="button" disabled={busy} onClick={cashReceived} className={`${btnPrimary} mt-3 w-full`}>{a.driver.cashReceived}</button>
          </div>
        )}
        {beforeStart && !cancelling && (
          <button type="button" onClick={() => setCancelling(true)} className="w-full text-sm font-semibold text-red-700">{a.driver.cancelRide}</button>
        )}
        {beforeStart && cancelling && (
          <div className="space-y-2 rounded-2xl border border-red-200 p-3">
            {a.driver.cancelReasons.map((r) => (
              <button key={r} type="button" disabled={busy} onClick={() => act("CANCELLED", { reason: r })} className="block w-full rounded-xl border border-line px-3 py-2 text-left text-sm hover:bg-red-50">{r}</button>
            ))}
            <button type="button" onClick={() => setCancelling(false)} className="w-full text-sm text-muted">{a.common.back}</button>
          </div>
        )}
        <ErrorNote message={error} />
      </div>
    </Card>
  );
}

function RatePassenger({ rideId, onDone }: { rideId: string; onDone: () => void }) {
  const { a } = useApp();
  const [rating, setRating] = useState(0);
  const send = async (n: number) => {
    setRating(n);
    await api(`/api/driver/rides/${rideId}/review`, { body: { rating: n } }).catch(() => undefined);
    setTimeout(onDone, 800);
  };
  return (
    <Card>
      <h2 className="font-bold">{a.driver.ratePassenger}</h2>
      <div className="mt-2 flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" aria-label={`${n}`} onClick={() => send(n)} className={`text-4xl leading-none ${n <= rating ? "text-amber-400" : "text-line"}`}>★</button>
        ))}
      </div>
    </Card>
  );
}
