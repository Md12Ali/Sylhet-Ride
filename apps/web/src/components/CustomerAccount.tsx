"use client";

import { useCallback, useEffect, useState } from "react";
import { formatBDT } from "@sylhet-ride/core";
import { useApp } from "@/i18n/app-dictionary";
import { api, ApiError, type CustomerMe, type RideListItem, type RideView } from "@/lib/api";
import { AppShell, Badge, btnPrimary, Card, ErrorNote, fmtDhaka, inputCls, Spinner, statusTone, useSession } from "./AppShell";

type Tab = "rides" | "safety" | "places" | "support" | "notifications" | "profile";
const TABS: Tab[] = ["rides", "safety", "places", "support", "notifications", "profile"];

export function CustomerAccount({ initialTab, prefillRef }: { initialTab: string | null; prefillRef: string | null }) {
  const { user, state } = useSession();
  const { a } = useApp();
  const [tab, setTab] = useState<Tab>(TABS.includes(initialTab as Tab) ? (initialTab as Tab) : "rides");

  useEffect(() => {
    // Drivers and admins have their own dashboards.
    if (user?.role === "DRIVER") window.location.replace("/driver");
    if (user?.role === "ADMIN") window.location.replace("/admin");
  }, [user]);

  if (state === "loading" || !user || user.role !== "CUSTOMER")
    return (
      <AppShell user={user}>
        <Spinner label={a.common.loading} />
      </AppShell>
    );

  return (
    <AppShell user={user}>
      <h1 className="text-2xl font-extrabold text-charcoal">{a.account.title}</h1>
      <div className="-mx-4 mt-4 overflow-x-auto px-4">
        <div className="flex w-max gap-2" role="tablist">
          {TABS.map((k) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap ${tab === k ? "bg-brand-800 text-white" : "bg-white text-ink shadow-[var(--shadow-card)]"}`}>
              {a.account.tabs[k]}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-5">
        {tab === "rides" && <RidesTab />}
        {tab === "safety" && <SafetyTab />}
        {tab === "places" && <PlacesTab />}
        {tab === "support" && <SupportTab prefillRef={prefillRef} />}
        {tab === "notifications" && <NotificationsTab />}
        {tab === "profile" && <ProfileTab />}
      </div>
    </AppShell>
  );
}

function useErr() {
  const { t } = useApp();
  const [error, setError] = useState<string | null>(null);
  const fail = useCallback((err: unknown) => setError(err instanceof ApiError ? err.message : t.common.error), [t.common.error]);
  return { error, setError, fail };
}

// ───────────── Rides ─────────────

interface ScheduledItem { id: string; code: string; vehicleType: string; scheduledFor: string; pickupAddress: string | null; dropoffAddress: string | null; estimatedFarePoisha: number }

function RidesTab() {
  const { a, t, locale } = useApp();
  const { error, fail } = useErr();
  const [active, setActive] = useState<RideView | null>(null);
  const [scheduled, setScheduled] = useState<ScheduledItem[]>([]);
  const [items, setItems] = useState<RideListItem[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api<{ booking: RideView | null }>("/api/bookings/active"), api<{ items: ScheduledItem[] }>("/api/bookings/scheduled"), api<{ items: RideListItem[]; nextCursor: string | null }>("/api/bookings")])
      .then(([act, sch, list]) => {
        setActive(act.booking);
        setScheduled(sch.items);
        setItems(list.items);
        setCursor(list.nextCursor);
      })
      .catch(fail);
  }, [fail]);

  const more = async () => {
    if (!cursor) return;
    try {
      const r = await api<{ items: RideListItem[]; nextCursor: string | null }>(`/api/bookings?cursor=${cursor}`);
      setItems((prev) => [...(prev ?? []), ...r.items]);
      setCursor(r.nextCursor);
    } catch (err) {
      fail(err);
    }
  };

  if (!items) return error ? <ErrorNote message={error} /> : <Spinner />;
  return (
    <div className="space-y-5">
      <ErrorNote message={error} />
      {active && (
        <a href={`/rides/${active.id}`} className="block rounded-[var(--radius-card)] bg-brand-950 p-5 text-white shadow-[var(--shadow-lift)]">
          <p className="text-xs font-semibold tracking-wide text-tea uppercase">{a.account.active}</p>
          <p className="mt-1 text-lg font-extrabold">{t.status[active.status] ?? active.status}</p>
          <p className="mt-1 text-sm text-white/75">{active.code} · {active.dropoff.address}</p>
          <span className="mt-3 inline-block rounded-full bg-emerald-accent px-4 py-1.5 text-sm font-bold text-brand-950">{a.account.open} →</span>
        </a>
      )}
      {scheduled.length > 0 && (
        <Card>
          <h2 className="font-bold">{a.account.upcoming}</h2>
          <ul className="mt-3 divide-y divide-line">
            {scheduled.map((s) => (
              <li key={s.id}>
                <a href={`/rides/${s.id}`} className="flex items-center justify-between gap-3 py-3">
                  <span>
                    <span className="block font-semibold">{fmtDhaka(s.scheduledFor, locale)}</span>
                    <span className="block text-sm text-muted">{s.dropoffAddress}</span>
                  </span>
                  <span className="font-bold">{formatBDT(s.estimatedFarePoisha, locale)}</span>
                </a>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card>
        <h2 className="font-bold">{a.account.history}</h2>
        {items.length === 0 ? (
          <p className="mt-3 text-sm text-muted">{a.common.none}</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {items.map((r) => (
              <li key={r.id}>
                <a href={`/rides/${r.id}`} className="flex items-start justify-between gap-3 py-3">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-charcoal">{r.dropoffAddress ?? "—"}</span>
                    <span className="block truncate text-sm text-muted">{r.pickupAddress ?? "—"}</span>
                    <span className="mt-1 block text-xs text-muted">{r.code} · {fmtDhaka(r.createdAt, locale)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-bold">{formatBDT(r.finalFarePoisha ?? r.estimatedFarePoisha, locale)}</span>
                    <Badge tone={statusTone(r.status)}>{t.status[r.status] ?? r.status}</Badge>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
        {cursor && (
          <button type="button" onClick={more} className="mt-3 w-full rounded-xl py-2 text-sm font-semibold text-brand-700 hover:bg-surface">
            {a.account.loadMore}
          </button>
        )}
      </Card>
    </div>
  );
}

// ───────────── Safety ─────────────

interface Contact { id: string; name: string; phone: string; relation: string | null }

function SafetyTab() {
  const { a, num } = useApp();
  const { error, setError, fail } = useErr();
  const [items, setItems] = useState<Contact[] | null>(null);
  const [form, setForm] = useState({ name: "", phone: "", relation: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ items: Contact[] }>("/api/customers/me/emergency-contacts").then((r) => setItems(r.items)).catch(fail);
  }, [fail]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const c = await api<Contact>("/api/customers/me/emergency-contacts", { body: { name: form.name, phone: form.phone, relation: form.relation || undefined } });
      setItems((prev) => [...(prev ?? []), c]);
      setForm({ name: "", phone: "", relation: "" });
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string) => {
    try {
      await api(`/api/customers/me/emergency-contacts/${id}`, { method: "DELETE" });
      setItems((prev) => (prev ?? []).filter((c) => c.id !== id));
    } catch (err) {
      fail(err);
    }
  };

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <Card>
        <h2 className="font-bold">{a.account.contacts}</h2>
        <p className="mt-1 text-sm text-muted">{a.account.contactsHint}</p>
        {!items ? (
          <Spinner />
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {items.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-3">
                <span>
                  <span className="block font-semibold">{c.name}{c.relation ? ` · ${c.relation}` : ""}</span>
                  <span className="block text-sm text-muted">{num(c.phone.replace(/^\+88/, ""))}</span>
                </span>
                <button type="button" onClick={() => remove(c.id)} className="text-sm font-semibold text-red-700">{a.common.delete}</button>
              </li>
            ))}
          </ul>
        )}
        {items && items.length < 5 && (
          <form onSubmit={add} className="mt-3 space-y-3 border-t border-line pt-4">
            <label className="block text-sm font-semibold">{a.account.contactName}<input required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} /></label>
            <label className="block text-sm font-semibold">{a.account.contactPhone}<input required type="tel" inputMode="tel" placeholder="01XXXXXXXXX" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputCls} /></label>
            <label className="block text-sm font-semibold">{a.account.contactRelation} <span className="font-normal text-muted">({a.common.optional})</span><input value={form.relation} onChange={(e) => setForm({ ...form, relation: e.target.value })} className={inputCls} /></label>
            <ErrorNote message={error} />
            <button disabled={busy} className={`${btnPrimary} w-full`}>{busy ? "…" : a.account.add}</button>
          </form>
        )}
      </Card>
      <Card>
        <ul className="space-y-3 text-sm text-ink">
          {a.account.safetyTips.map((tip) => (
            <li key={tip} className="flex gap-3"><span className="mt-1 size-2 shrink-0 rounded-full bg-emerald-accent" />{tip}</li>
          ))}
        </ul>
        <a href="tel:999" className="mt-5 block rounded-2xl bg-red-600 py-3 text-center font-extrabold text-white">999</a>
      </Card>
    </div>
  );
}

// ───────────── Saved places ─────────────

interface SavedPlace { label: string; address: string; lat: number; lng: number }

function PlacesTab() {
  const { a } = useApp();
  const { error, setError, fail } = useErr();
  const [items, setItems] = useState<SavedPlace[] | null>(null);
  const [label, setLabel] = useState("");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ items: SavedPlace[] }>("/api/customers/me/places").then((r) => setItems(r.items)).catch(fail);
  }, [fail]);

  const save = async (next: SavedPlace[]) => {
    const r = await api<{ items: SavedPlace[] }>("/api/customers/me/places", { method: "PUT", body: { items: next } });
    setItems(r.items);
  };
  const addCurrent = async () => {
    if (!label.trim()) return setError(a.account.placeLabel);
    setBusy(true);
    setError(null);
    navigator.geolocation?.getCurrentPosition(
      async (pos) => {
        try {
          await save([...(items ?? []), { label: label.trim(), address: address.trim() || label.trim(), lat: pos.coords.latitude, lng: pos.coords.longitude }]);
          setLabel("");
          setAddress("");
        } catch (err) {
          fail(err);
        } finally {
          setBusy(false);
        }
      },
      () => {
        setBusy(false);
        setError("GPS");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  return (
    <Card>
      <p className="text-sm text-muted">{a.account.placesHint}</p>
      {!items ? (
        <Spinner />
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {items.map((p, i) => (
            <li key={`${p.label}-${i}`} className="flex items-center justify-between gap-3 py-3">
              <span className="min-w-0">
                <span className="block font-semibold">{p.label}</span>
                <span className="block truncate text-sm text-muted">{p.address}</span>
              </span>
              <span className="flex shrink-0 gap-3 text-sm font-semibold">
                <a href={`/?to=${p.lat.toFixed(6)},${p.lng.toFixed(6)}&label=${encodeURIComponent(p.label)}#book`} className="text-brand-700">{a.account.bookTo}</a>
                <button type="button" onClick={() => save(items.filter((_, j) => j !== i)).catch(fail)} className="text-red-700">{a.common.delete}</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {items && items.length < 10 && (
        <div className="mt-3 space-y-3 border-t border-line pt-4">
          <label className="block text-sm font-semibold">{a.account.placeLabel}<input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={30} className={inputCls} /></label>
          <label className="block text-sm font-semibold">{a.account.placeAddress} <span className="font-normal text-muted">({a.common.optional})</span><input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200} className={inputCls} /></label>
          <ErrorNote message={error} />
          <button type="button" disabled={busy} onClick={addCurrent} className={`${btnPrimary} w-full`}>{busy ? "…" : a.account.placeUseCurrent}</button>
        </div>
      )}
    </Card>
  );
}

// ───────────── Support / complaints ─────────────

interface ComplaintItem { id: string; category: string; description: string; status: string; resolution: string | null; createdAt: string; booking: { code: string } | null; messages: { body: string; createdAt: string; fromMe: boolean }[] }
const CATS = ["SAFETY", "FARE", "BEHAVIOUR", "PAYMENT", "LOST_ITEM", "APP", "OTHER"];

function SupportTab({ prefillRef }: { prefillRef: string | null }) {
  const { a, locale } = useApp();
  const { error, setError, fail } = useErr();
  const [items, setItems] = useState<ComplaintItem[] | null>(null);
  const [form, setForm] = useState({ category: "FARE", description: "", bookingCode: prefillRef ?? "" });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [replies, setReplies] = useState<Record<string, string>>({});

  const load = useCallback(() => api<{ items: ComplaintItem[] }>("/api/me/complaints").then((r) => setItems(r.items)).catch(fail), [fail]);
  useEffect(() => {
    load();
  }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/me/complaints", { body: { category: form.category, description: form.description, bookingCode: form.bookingCode.trim() || undefined } });
      setForm({ category: "FARE", description: "", bookingCode: "" });
      setDone(true);
      load();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };
  const reply = async (id: string) => {
    const body = replies[id]?.trim();
    if (!body) return;
    try {
      await api(`/api/me/complaints/${id}/messages`, { body: { body } });
      setReplies({ ...replies, [id]: "" });
      load();
    } catch (err) {
      fail(err);
    }
  };

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <Card>
        <h2 className="font-bold">{a.account.complaintTitle}</h2>
        <form onSubmit={submit} className="mt-3 space-y-3">
          <label className="block text-sm font-semibold">{a.account.category}
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputCls}>
              {CATS.map((c) => <option key={c} value={c}>{a.account.categories[c]}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold">{a.account.bookingRef}<input value={form.bookingCode} onChange={(e) => setForm({ ...form, bookingCode: e.target.value })} maxLength={12} className={inputCls} /></label>
          <label className="block text-sm font-semibold">{a.account.description}<textarea required minLength={10} maxLength={2000} rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} /></label>
          <ErrorNote message={error} />
          {done && <p className="rounded-xl bg-mint p-3 text-sm">{a.account.submitted}</p>}
          <button disabled={busy} className={`${btnPrimary} w-full`}>{busy ? "…" : a.account.submit}</button>
        </form>
      </Card>
      <Card>
        <h2 className="font-bold">{a.account.yourComplaints}</h2>
        {!items ? <Spinner /> : items.length === 0 ? <p className="mt-3 text-sm text-muted">{a.common.none}</p> : (
          <ul className="mt-3 space-y-4">
            {items.map((c) => (
              <li key={c.id} className="rounded-xl border border-line p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">{a.account.categories[c.category] ?? c.category}{c.booking ? ` · ${c.booking.code}` : ""}</span>
                  <Badge tone={statusTone(c.status)}>{a.account.status[c.status] ?? c.status}</Badge>
                </div>
                <p className="mt-1 text-sm text-ink">{c.description}</p>
                <p className="mt-1 text-xs text-muted">{fmtDhaka(c.createdAt, locale)}</p>
                {c.messages.map((m, i) => (
                  <p key={i} className={`mt-2 rounded-lg p-2 text-sm ${m.fromMe ? "bg-surface" : "bg-mint"}`}>{m.body}</p>
                ))}
                {c.resolution && <p className="mt-2 rounded-lg bg-mint p-2 text-sm font-semibold">{c.resolution}</p>}
                {c.status !== "CLOSED" && (
                  <div className="mt-2 flex gap-2">
                    <input value={replies[c.id] ?? ""} onChange={(e) => setReplies({ ...replies, [c.id]: e.target.value })} className="min-w-0 flex-1 rounded-xl border-2 border-line px-3 py-2 text-sm outline-none focus:border-emerald-accent" placeholder={a.account.reply} />
                    <button type="button" onClick={() => reply(c.id)} className="rounded-xl bg-brand-800 px-3 text-sm font-bold text-white">{a.common.send}</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

// ───────────── Notifications ─────────────

interface Note { id: string; title: string; body: string; readAt: string | null; createdAt: string; data: { bookingId?: string } | null }

function NotificationsTab() {
  const { a, locale } = useApp();
  const { error, fail } = useErr();
  const [items, setItems] = useState<Note[] | null>(null);
  useEffect(() => {
    api<{ items: Note[] }>("/api/me/notifications").then((r) => setItems(r.items)).catch(fail);
  }, [fail]);
  const markAll = async () => {
    await api("/api/me/notifications/read-all", { method: "POST" }).catch(fail);
    setItems((prev) => (prev ?? []).map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
  };
  return (
    <Card>
      <div className="flex justify-end">
        <button type="button" onClick={markAll} className="text-sm font-semibold text-brand-700">{a.account.markRead}</button>
      </div>
      <ErrorNote message={error} />
      {!items ? <Spinner /> : items.length === 0 ? <p className="text-sm text-muted">{a.common.none}</p> : (
        <ul className="divide-y divide-line">
          {items.map((n) => {
            const inner = (
              <>
                <span className="flex items-center gap-2 font-semibold">{!n.readAt && <span className="size-2 rounded-full bg-emerald-accent" />}{n.title}</span>
                <span className="block text-sm text-ink">{n.body}</span>
                <span className="block text-xs text-muted">{fmtDhaka(n.createdAt, locale)}</span>
              </>
            );
            return <li key={n.id} className="py-3">{n.data?.bookingId ? <a href={`/rides/${n.data.bookingId}`} className="block">{inner}</a> : inner}</li>;
          })}
        </ul>
      )}
    </Card>
  );
}

// ───────────── Profile ─────────────

function ProfileTab() {
  const { a, num } = useApp();
  const { error, setError, fail } = useErr();
  const [me, setMe] = useState<(CustomerMe & { email: string | null }) | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    api<CustomerMe & { email: string | null }>("/api/customers/me")
      .then((m) => {
        setMe(m);
        setName(m.name ?? "");
        setEmail(m.email ?? "");
      })
      .catch(fail);
  }, [fail]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    try {
      await api("/api/customers/me", { method: "PATCH", body: { name: name.trim() || undefined, email: email.trim() || undefined } });
      setSaved(true);
    } catch (err) {
      fail(err);
    }
  };
  if (!me) return error ? <ErrorNote message={error} /> : <Spinner />;
  return (
    <Card className="max-w-lg">
      <form onSubmit={save} className="space-y-3">
        <label className="block text-sm font-semibold">{a.account.name}<input value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={80} className={inputCls} /></label>
        <label className="block text-sm font-semibold">{a.account.email}<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} /></label>
        <div className="text-sm"><span className="font-semibold">{a.account.phone}:</span> {num(me.phone.replace(/^\+88/, ""))} ✓</div>
        <div className="text-sm"><span className="font-semibold">{a.account.nid}:</span> {me.nid ? num(me.nid) : a.account.nidNone}</div>
        <ErrorNote message={error} />
        {saved && <p className="text-sm font-semibold text-brand-800">{a.account.saved}</p>}
        <button className={`${btnPrimary} w-full`}>{a.common.save}</button>
      </form>
    </Card>
  );
}
