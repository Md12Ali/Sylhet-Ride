"use client";

import { useCallback, useEffect, useState } from "react";
import { formatBDT } from "@sylhet-ride/core";
import { api, apiBlobUrl, ApiError } from "@/lib/api";
import { AppShell, Badge, btnPrimary, btnSecondary, Card, ErrorNote, inputCls, Spinner, statusTone, useSession } from "./AppShell";

/** Staff dashboard (English). Each section only shows if the admin's role has the permission. */

type Section = "overview" | "drivers" | "bookings" | "customers" | "complaints" | "fares" | "finance" | "settings" | "audit";
const SECTIONS: { key: Section; label: string; perm: string }[] = [
  { key: "overview", label: "Overview", perm: "dashboard:read" },
  { key: "drivers", label: "Drivers", perm: "drivers:read" },
  { key: "bookings", label: "Bookings", perm: "bookings:read" },
  { key: "customers", label: "Customers", perm: "bookings:read" },
  { key: "complaints", label: "Complaints & SOS", perm: "bookings:read" },
  { key: "fares", label: "Fares", perm: "fares:read" },
  { key: "finance", label: "Commission", perm: "finance:read" },
  { key: "settings", label: "Settings", perm: "dashboard:read" },
  { key: "audit", label: "Audit log", perm: "settings:write" },
];

const tk = (p: number) => formatBDT(Math.round(p), "en");
const when = (d: string | null | undefined) => (d ? new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" }).format(new Date(d)) : "—");
const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong");

interface AdminMe { name: string | null; role: string; permissions: string[] }

export function AdminApp() {
  const { user, state } = useSession("ADMIN");
  const [me, setMe] = useState<AdminMe | null>(null);
  const [section, setSection] = useState<Section>("overview");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (state === "ready") api<AdminMe>("/api/admin/me").then(setMe).catch((e) => setError(errMsg(e)));
  }, [state]);

  if (state === "wrong-role")
    return (
      <AppShell user={user}>
        <Card>This page is for Sylhet Ride staff only.</Card>
      </AppShell>
    );
  if (!me)
    return (
      <AppShell user={user} wide>
        <ErrorNote message={error} />
        <Spinner label="Loading…" />
      </AppShell>
    );
  const can = (p: string) => me.permissions.includes("*") || me.permissions.includes(p);
  const visible = SECTIONS.filter((s) => can(s.perm));

  return (
    <AppShell user={user} wide>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-charcoal">Admin</h1>
          <p className="text-sm text-muted">{me.name ?? "Staff"} · {me.role.replaceAll("_", " ").toLowerCase()}</p>
        </div>
      </div>
      <div className="-mx-4 mt-4 overflow-x-auto px-4">
        <div className="flex w-max gap-2">
          {visible.map((s) => (
            <button key={s.key} type="button" onClick={() => setSection(s.key)} className={`rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap ${section === s.key ? "bg-brand-800 text-white" : "bg-white text-ink shadow-[var(--shadow-card)]"}`}>
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-5">
        {section === "overview" && <Overview go={setSection} />}
        {section === "drivers" && <Drivers canReview={can("drivers:review")} />}
        {section === "bookings" && <Bookings canWrite={can("bookings:write")} />}
        {section === "customers" && <Customers canWrite={can("bookings:write")} />}
        {section === "complaints" && <Complaints canWrite={can("bookings:write")} />}
        {section === "fares" && <Fares canWrite={can("fares:write")} />}
        {section === "finance" && <Finance canWrite={can("finance:write")} />}
        {section === "settings" && <Settings canWrite={can("settings:write")} />}
        {section === "audit" && <Audit />}
      </div>
    </AppShell>
  );
}

function useLoad<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    if (!path) return;
    api<T>(path).then((d) => { setData(d); setError(null); }).catch((e) => setError(errMsg(e)));
  }, [path]);
  useEffect(reload, [reload]);
  return { data, error, reload, setError };
}

function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead className="border-b border-line text-xs tracking-wide text-muted uppercase">
          <tr>{head.map((h) => <th key={h} className="px-5 py-2 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}
const td = "px-5 py-3 align-top";

// ───────────── Overview ─────────────

interface Dash {
  customers: number;
  drivers: { total: number; approved: number; pending: number; online: number };
  bookings: { total: number; completed: number; cancelled: number; cashRides: number; bkashRides: number };
  money: { rideValuePoisha: number; commissionPoisha: number; commissionOutstandingPoisha: number };
  queues?: { pendingDocuments: number; openComplaints: number; openSafety: number; activeRides: number; scheduled: number };
  recentActivity: { action: string; entityType: string; createdAt: string }[];
}

function Overview({ go }: { go: (s: Section) => void }) {
  const { data, error } = useLoad<Dash>("/api/admin/dashboard");
  if (!data) return error ? <ErrorNote message={error} /> : <Spinner />;
  const q = data.queues;
  const kpi = (label: string, value: string | number, onClick?: () => void, warn?: boolean) => (
    <button type="button" onClick={onClick} disabled={!onClick} className={`rounded-[var(--radius-card)] p-4 text-left shadow-[var(--shadow-card)] ${warn ? "bg-amber-50" : "bg-white"} ${onClick ? "hover:ring-2 hover:ring-emerald-accent" : ""}`}>
      <p className="text-xs font-semibold text-muted uppercase">{label}</p>
      <p className={`mt-1 text-2xl font-extrabold ${warn ? "text-amber-900" : "text-charcoal"}`}>{value}</p>
    </button>
  );
  return (
    <div className="space-y-5">
      {q && q.openSafety > 0 && (
        <button type="button" onClick={() => go("complaints")} className="w-full rounded-2xl bg-red-600 p-4 text-left font-bold text-white">
          ⚠ {q.openSafety} open safety / SOS report{q.openSafety > 1 ? "s" : ""} — review now
        </button>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {q && kpi("Active rides", q.activeRides, () => go("bookings"))}
        {q && kpi("Pre-bookings", q.scheduled, () => go("bookings"))}
        {kpi("Drivers to review", data.drivers.pending, () => go("drivers"), data.drivers.pending > 0)}
        {q && kpi("Documents to check", q.pendingDocuments, () => go("drivers"), q.pendingDocuments > 0)}
        {kpi("Drivers online", `${data.drivers.online} / ${data.drivers.approved}`)}
        {kpi("Customers", data.customers, () => go("customers"))}
        {kpi("Completed rides", data.bookings.completed)}
        {kpi("Cancelled rides", data.bookings.cancelled)}
        {kpi("Ride value", tk(data.money.rideValuePoisha))}
        {kpi("Commission earned", tk(data.money.commissionPoisha))}
        {kpi("Cash commission owed", tk(data.money.commissionOutstandingPoisha), () => go("finance"), data.money.commissionOutstandingPoisha > 0)}
        {q && kpi("Open complaints", q.openComplaints, () => go("complaints"), q.openComplaints > 0)}
      </div>
      <Card>
        <h2 className="font-bold">Recent admin activity</h2>
        <ul className="mt-2 divide-y divide-line text-sm">
          {data.recentActivity.map((r, i) => (
            <li key={i} className="flex justify-between py-2"><span className="font-mono">{r.action}</span><span className="text-muted">{when(r.createdAt)}</span></li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

// ───────────── Drivers ─────────────

interface DriverRow { id: string; name: string | null; phone: string; status: string; isOnline: boolean; nid: string | null; vehicles: { registrationNumber: string; type: string }[]; ratingAvg: string | null; updatedAt: string }
interface DriverDetail {
  id: string; userId: string; name: string | null; phone: string; accountStatus: string; status: string; isOnline: boolean; dateOfBirth: string | null; operatingArea: string | null;
  nid: string | null; licence: string | null; licenceExpiresAt: string | null; consentGivenAt: string | null; ratingAvg: string | null; ratingCount: number; trips: number; balancePoisha: number;
  vehicle: { registrationNumber: string; type: string; model: string | null; year: number | null; colour: string | null; seats: number | null } | null;
  requiredDocuments: string[];
  documents: { id: string; kind: "driver" | "vehicle"; type: string; mimeType: string; sizeBytes: number; reviewStatus: string; reviewNote: string | null; expiresAt: string | null; uploadedAt: string }[];
  history: { fromStatus: string; toStatus: string; note: string | null; createdAt: string }[];
}
const NEXT_STATUSES: Record<string, string[]> = {
  SUBMITTED: ["UNDER_REVIEW"],
  UNDER_REVIEW: ["APPROVED", "MORE_INFO_REQUIRED", "REJECTED"],
  MORE_INFO_REQUIRED: ["UNDER_REVIEW", "REJECTED"],
  APPROVED: ["SUSPENDED"],
  REJECTED: ["UNDER_REVIEW"],
  SUSPENDED: ["APPROVED", "REJECTED"],
};

function Drivers({ canReview }: { canReview: boolean }) {
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const { data, error, reload } = useLoad<{ total: number; items: DriverRow[] }>(`/api/admin/drivers?${new URLSearchParams({ ...(status ? { status } : {}), ...(query ? { search: query } : {}) })}`);
  if (open) return <DriverFile id={open} canReview={canReview} onBack={() => { setOpen(null); reload(); }} />;
  return (
    <Card>
      <div className="flex flex-wrap gap-2">
        {["", "SUBMITTED", "UNDER_REVIEW", "MORE_INFO_REQUIRED", "APPROVED", "SUSPENDED", "REJECTED", "DRAFT"].map((s) => (
          <button key={s} type="button" onClick={() => setStatus(s)} className={`rounded-full px-3 py-1 text-xs font-bold ${status === s ? "bg-brand-800 text-white" : "bg-surface text-ink"}`}>{s ? s.replaceAll("_", " ") : "ALL"}</button>
        ))}
        <form onSubmit={(e) => { e.preventDefault(); setQuery(search.trim()); }} className="ml-auto flex gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, phone or reg. no." className="rounded-xl border-2 border-line px-3 py-1.5 text-sm" />
          <button className="rounded-xl bg-brand-800 px-3 text-sm font-bold text-white">Search</button>
        </form>
      </div>
      <ErrorNote message={error} />
      {!data ? <Spinner /> : (
        <>
          <p className="mt-3 text-sm text-muted">{data.total} driver(s)</p>
          <Table head={["Driver", "Vehicle", "Status", "Rating", "Updated", ""]}>
            {data.items.map((d) => (
              <tr key={d.id}>
                <td className={td}><b>{d.name ?? "—"}</b><br /><span className="text-muted">{d.phone}</span>{d.isOnline && <> · <span className="font-bold text-brand-700">online</span></>}</td>
                <td className={td}>{d.vehicles.map((v) => `${v.type} ${v.registrationNumber}`).join(", ") || "—"}</td>
                <td className={td}><Badge tone={statusTone(d.status)}>{d.status.replaceAll("_", " ")}</Badge></td>
                <td className={td}>{d.ratingAvg ? `★ ${Number(d.ratingAvg).toFixed(1)}` : "—"}</td>
                <td className={td}>{when(d.updatedAt)}</td>
                <td className={td}><button type="button" onClick={() => setOpen(d.id)} className="font-bold text-brand-700">Open →</button></td>
              </tr>
            ))}
          </Table>
        </>
      )}
    </Card>
  );
}

function DriverFile({ id, canReview, onBack }: { id: string; canReview: boolean; onBack: () => void }) {
  const { data: d, error, reload, setError } = useLoad<DriverDetail>(`/api/admin/drivers/${id}`);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [viewer, setViewer] = useState<{ url: string; mime: string; title: string } | null>(null);

  const setStatus = async (status: string) => {
    if (note.trim().length < 3) return setError("Write a short note for the driver and the record (min. 3 characters).");
    setBusy(true);
    try {
      await api(`/api/admin/drivers/${id}/status`, { body: { status, note: note.trim() } });
      setNote("");
      reload();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const review = async (doc: DriverDetail["documents"][number], decision: "VERIFIED" | "REJECTED") => {
    let reviewNote: string | undefined;
    if (decision === "REJECTED") {
      reviewNote = window.prompt("Reason shown to the driver (e.g. blurry photo, expired):") ?? undefined;
      if (!reviewNote) return;
    }
    try {
      await api(`/api/admin/documents/${doc.kind}/${doc.id}/review`, { body: { decision, note: reviewNote } });
      reload();
    } catch (e) {
      setError(errMsg(e));
    }
  };
  const view = async (doc: DriverDetail["documents"][number]) => {
    try {
      const url = await apiBlobUrl(`/api/admin/documents/${doc.kind}/${doc.id}/file`);
      setViewer({ url, mime: doc.mimeType, title: doc.type.replaceAll("_", " ") });
    } catch (e) {
      setError(errMsg(e));
    }
  };
  const suspendAccount = async (status: "ACTIVE" | "SUSPENDED") => {
    const n = window.prompt(status === "SUSPENDED" ? "Reason for suspending this account:" : "Reason for re-activating:");
    if (!n || !d) return;
    try {
      await api(`/api/admin/users/${d.userId}/status`, { body: { status, note: n } });
      reload();
    } catch (e) {
      setError(errMsg(e));
    }
  };

  if (!d) return error ? <ErrorNote message={error} /> : <Spinner />;
  const missing = d.requiredDocuments.filter((t) => !d.documents.some((x) => x.type === t));
  return (
    <div className="space-y-5">
      <button type="button" onClick={onBack} className="text-sm font-bold text-brand-700">← All drivers</button>
      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <Card className="space-y-2 text-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold">{d.name ?? "—"}</h2>
            <Badge tone={statusTone(d.status)}>{d.status.replaceAll("_", " ")}</Badge>
          </div>
          <p>Phone: {d.phone} · Account: <Badge tone={statusTone(d.accountStatus)}>{d.accountStatus}</Badge></p>
          <p>Date of birth: {d.dateOfBirth?.slice(0, 10) ?? "—"} · Area: {d.operatingArea ?? "—"}</p>
          <p>NID: {d.nid ?? "—"} · Licence: {d.licence ?? "—"} (expires {d.licenceExpiresAt?.slice(0, 10) ?? "—"})</p>
          <p>Vehicle: {d.vehicle ? `${d.vehicle.type} · ${d.vehicle.registrationNumber} · ${d.vehicle.model ?? ""} ${d.vehicle.year ?? ""} ${d.vehicle.colour ?? ""} · ${d.vehicle.seats ?? "?"} seats` : "—"}</p>
          <p>Consent: {d.consentGivenAt ? when(d.consentGivenAt) : "not given"} · Trips: {d.trips} · Rating: {d.ratingCount ? `★ ${Number(d.ratingAvg).toFixed(1)} (${d.ratingCount})` : "—"}</p>
          <p>Balance: {d.balancePoisha < 0 ? `owes ${tk(-d.balancePoisha)}` : tk(d.balancePoisha)}</p>
          {d.vehicle?.year && new Date().getFullYear() - d.vehicle.year > (d.vehicle.type === "MOTORCYCLE" ? 3 : 5) && (
            <p className="rounded-lg bg-amber-50 p-2 text-amber-900">Check vehicle age against the BRTA ride-sharing rules ({d.vehicle.year}).</p>
          )}
          {canReview && (NEXT_STATUSES[d.status] ?? []).length > 0 && (
            <div className="space-y-2 border-t border-line pt-3">
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Note (sent to the driver by SMS for 'more info' / rejection)" className={inputCls} />
              <div className="flex flex-wrap gap-2">
                {(NEXT_STATUSES[d.status] ?? []).map((s) => (
                  <button key={s} type="button" disabled={busy} onClick={() => setStatus(s)} className={s === "APPROVED" ? btnPrimary : btnSecondary}>{s.replaceAll("_", " ")}</button>
                ))}
              </div>
            </div>
          )}
          <div className="border-t border-line pt-3">
            {d.accountStatus === "ACTIVE" ? (
              <button type="button" onClick={() => suspendAccount("SUSPENDED")} className="text-sm font-bold text-red-700">Suspend login</button>
            ) : (
              <button type="button" onClick={() => suspendAccount("ACTIVE")} className="text-sm font-bold text-brand-700">Re-activate login</button>
            )}
          </div>
          <ErrorNote message={error} />
        </Card>
        <Card>
          <h2 className="font-bold">Documents</h2>
          {missing.length > 0 && <p className="mt-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-900">Missing: {missing.join(", ").replaceAll("_", " ")}</p>}
          <ul className="mt-2 divide-y divide-line text-sm">
            {d.documents.map((doc) => (
              <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span>
                  <b>{doc.type.replaceAll("_", " ")}</b> <Badge tone={statusTone(doc.reviewStatus)}>{doc.reviewStatus}</Badge>
                  <br />
                  <span className="text-muted">{(doc.sizeBytes / 1024).toFixed(0)} KB · uploaded {when(doc.uploadedAt)}{doc.expiresAt ? ` · expires ${doc.expiresAt.slice(0, 10)}` : ""}</span>
                  {doc.reviewNote && <><br /><span className="text-red-800">{doc.reviewNote}</span></>}
                </span>
                {canReview && (
                  <span className="flex gap-2">
                    <button type="button" onClick={() => view(doc)} className="rounded-lg bg-surface px-3 py-1.5 font-bold">View</button>
                    {doc.reviewStatus !== "VERIFIED" && <button type="button" onClick={() => review(doc, "VERIFIED")} className="rounded-lg bg-mint px-3 py-1.5 font-bold text-brand-900">Verify</button>}
                    {doc.reviewStatus !== "REJECTED" && <button type="button" onClick={() => review(doc, "REJECTED")} className="rounded-lg bg-red-50 px-3 py-1.5 font-bold text-red-800">Reject</button>}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <h3 className="mt-5 font-bold">History</h3>
          <ul className="mt-1 space-y-1 text-xs text-muted">
            {d.history.map((h, i) => <li key={i}>{when(h.createdAt)} · {h.fromStatus} → {h.toStatus}{h.note ? ` · ${h.note}` : ""}</li>)}
          </ul>
        </Card>
      </div>
      {viewer && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/80 p-4" role="dialog" aria-modal="true">
          <div className="mb-2 flex items-center justify-between text-white">
            <b>{viewer.title}</b>
            <button type="button" onClick={() => { URL.revokeObjectURL(viewer.url); setViewer(null); }} className="rounded-full bg-white/20 px-4 py-1.5 font-bold">Close</button>
          </div>
          {viewer.mime === "application/pdf" ? (
            <iframe src={viewer.url} title={viewer.title} className="flex-1 rounded-xl bg-white" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={viewer.url} alt={viewer.title} className="mx-auto max-h-full max-w-full flex-1 object-contain" />
          )}
        </div>
      )}
    </div>
  );
}

// ───────────── Bookings ─────────────

interface BookingRow { id: string; code: string; status: string; vehicleType: string; scheduledFor: string | null; dropoffDistrict: string | null; customer: string | null; customerPhone: string; customerNid: string | null; driver: string | null; pickup: string | null; dropoff: string | null; fare: number; paymentMethod: string; paymentStatus: string | undefined; cancelReason: string | null; createdAt: string }

function Bookings({ canWrite }: { canWrite: boolean }) {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, reload, setError } = useLoad<{ total: number; items: BookingRow[] }>(`/api/admin/bookings?${new URLSearchParams({ page: String(page), ...(status ? { status } : {}) })}`);
  const cancel = async (b: BookingRow) => {
    const reason = window.prompt(`Cancel ${b.code}? Reason (shown in the record):`);
    if (!reason) return;
    try {
      await api(`/api/admin/bookings/${b.id}/cancel`, { body: { reason } });
      reload();
    } catch (e) {
      setError(errMsg(e));
    }
  };
  return (
    <Card>
      <div className="flex flex-wrap gap-2">
        {["", "SEARCHING", "SCHEDULED", "DRIVER_ACCEPTED", "TRIP_STARTED", "TRIP_COMPLETED", "CANCELLED"].map((s) => (
          <button key={s} type="button" onClick={() => { setStatus(s); setPage(1); }} className={`rounded-full px-3 py-1 text-xs font-bold ${status === s ? "bg-brand-800 text-white" : "bg-surface text-ink"}`}>{s ? s.replaceAll("_", " ") : "ALL"}</button>
        ))}
      </div>
      <ErrorNote message={error} />
      {!data ? <Spinner /> : (
        <>
          <Table head={["Ref / time", "Customer", "Driver", "Route", "Fare", "Status", ""]}>
            {data.items.map((b) => (
              <tr key={b.id}>
                <td className={td}><b className="font-mono">{b.code}</b><br /><span className="text-muted">{when(b.createdAt)}</span>{b.scheduledFor && <><br /><span className="text-blue-800">Pickup {when(b.scheduledFor)}</span></>}</td>
                <td className={td}>{b.customer ?? "—"}<br /><span className="text-muted">{b.customerPhone}{b.customerNid ? ` · NID ${b.customerNid}` : ""}</span></td>
                <td className={td}>{b.driver ?? "—"}</td>
                <td className={`${td} max-w-xs`}><span className="line-clamp-1">{b.pickup}</span><span className="line-clamp-1 text-muted">→ {b.dropoff}{b.dropoffDistrict && b.dropoffDistrict !== "Sylhet" ? ` (${b.dropoffDistrict})` : ""}</span></td>
                <td className={td}>{tk(b.fare)}<br /><span className="text-muted">{b.vehicleType} · {b.paymentMethod} · {b.paymentStatus ?? ""}</span></td>
                <td className={td}><Badge tone={statusTone(b.status)}>{b.status.replaceAll("_", " ")}</Badge>{b.cancelReason && <><br /><span className="text-xs text-muted">{b.cancelReason}</span></>}</td>
                <td className={td}>{canWrite && !["TRIP_COMPLETED", "CANCELLED"].includes(b.status) && <button type="button" onClick={() => cancel(b)} className="font-bold text-red-700">Cancel</button>}</td>
              </tr>
            ))}
          </Table>
          <Pager page={page} total={data.total} setPage={setPage} />
        </>
      )}
    </Card>
  );
}

function Pager({ page, total, setPage }: { page: number; total: number; setPage: (n: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / 25));
  return (
    <div className="mt-4 flex items-center justify-between text-sm">
      <span className="text-muted">{total} total · page {page} of {pages}</span>
      <span className="flex gap-2">
        <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg bg-surface px-3 py-1.5 font-bold disabled:opacity-40">←</button>
        <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded-lg bg-surface px-3 py-1.5 font-bold disabled:opacity-40">→</button>
      </span>
    </div>
  );
}

// ───────────── Customers ─────────────

interface CustomerRow { userId: string; name: string | null; phone: string; status: string; nid: string | null; ratingAvg: string | null; rides: number; createdAt: string }

function Customers({ canWrite }: { canWrite: boolean }) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, reload, setError } = useLoad<{ total: number; items: CustomerRow[] }>(`/api/admin/customers?${new URLSearchParams({ page: String(page), ...(query ? { search: query } : {}) })}`);
  const setStatus = async (c: CustomerRow, status: "ACTIVE" | "SUSPENDED") => {
    const note = window.prompt(status === "SUSPENDED" ? `Suspend ${c.name ?? c.phone}? Reason:` : "Reason for re-activating:");
    if (!note) return;
    try {
      await api(`/api/admin/users/${c.userId}/status`, { body: { status, note } });
      reload();
    } catch (e) {
      setError(errMsg(e));
    }
  };
  return (
    <Card>
      <form onSubmit={(e) => { e.preventDefault(); setQuery(search.trim()); setPage(1); }} className="flex gap-2">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or phone" className="flex-1 rounded-xl border-2 border-line px-3 py-1.5 text-sm" />
        <button className="rounded-xl bg-brand-800 px-3 text-sm font-bold text-white">Search</button>
      </form>
      <ErrorNote message={error} />
      {!data ? <Spinner /> : (
        <>
          <Table head={["Customer", "NID", "Rides", "Rating", "Joined", "Account"]}>
            {data.items.map((c) => (
              <tr key={c.userId}>
                <td className={td}><b>{c.name ?? "—"}</b><br /><span className="text-muted">{c.phone}</span></td>
                <td className={td}>{c.nid ?? "—"}</td>
                <td className={td}>{c.rides}</td>
                <td className={td}>{c.ratingAvg ? `★ ${Number(c.ratingAvg).toFixed(1)}` : "—"}</td>
                <td className={td}>{when(c.createdAt)}</td>
                <td className={td}>
                  <Badge tone={statusTone(c.status)}>{c.status}</Badge>{" "}
                  {canWrite && (c.status === "ACTIVE" ? <button type="button" onClick={() => setStatus(c, "SUSPENDED")} className="text-xs font-bold text-red-700">Suspend</button> : <button type="button" onClick={() => setStatus(c, "ACTIVE")} className="text-xs font-bold text-brand-700">Re-activate</button>)}
                </td>
              </tr>
            ))}
          </Table>
          <Pager page={page} total={data.total} setPage={setPage} />
        </>
      )}
    </Card>
  );
}

// ───────────── Complaints ─────────────

interface ComplaintRow { id: string; category: string; description: string; isSafety: boolean; status: string; resolution: string | null; createdAt: string; reporter: { name: string | null; phone: string; role: string }; booking: { id: string; code: string } | null; messages: { body: string; isInternal: boolean; createdAt: string; author: string | null; authorRole: string }[] }

function Complaints({ canWrite }: { canWrite: boolean }) {
  const [status, setStatus] = useState("OPEN");
  const { data, error, reload, setError } = useLoad<{ items: ComplaintRow[] }>(`/api/admin/complaints${status ? `?status=${status}` : ""}`);
  const [msg, setMsg] = useState<Record<string, string>>({});
  const update = async (c: ComplaintRow, body: Record<string, unknown>) => {
    try {
      await api(`/api/admin/complaints/${c.id}`, { body });
      setMsg({ ...msg, [c.id]: "" });
      reload();
    } catch (e) {
      setError(errMsg(e));
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED", ""].map((s) => (
          <button key={s} type="button" onClick={() => setStatus(s)} className={`rounded-full px-3 py-1 text-xs font-bold ${status === s ? "bg-brand-800 text-white" : "bg-white text-ink"}`}>{s ? s.replaceAll("_", " ") : "ALL"}</button>
        ))}
      </div>
      <ErrorNote message={error} />
      {!data ? <Spinner /> : data.items.length === 0 ? <Card>No complaints here.</Card> : data.items.map((c) => (
        <Card key={c.id} className={c.isSafety ? "border-2 border-red-500" : ""}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold">{c.isSafety && "⚠ "}{c.category}{c.booking ? ` · ${c.booking.code}` : ""}</span>
            <Badge tone={statusTone(c.status)}>{c.status.replaceAll("_", " ")}</Badge>
          </div>
          <p className="mt-1 text-xs text-muted">{c.reporter.name ?? "—"} ({c.reporter.role.toLowerCase()}, {c.reporter.phone}) · {when(c.createdAt)}</p>
          <p className="mt-2 text-sm whitespace-pre-wrap">{c.description}</p>
          {c.messages.map((m, i) => (
            <p key={i} className={`mt-2 rounded-lg p-2 text-sm ${m.isInternal ? "bg-amber-50" : m.authorRole === "ADMIN" ? "bg-mint" : "bg-surface"}`}><b>{m.author ?? "—"}{m.isInternal ? " (internal)" : ""}:</b> {m.body}</p>
          ))}
          {c.resolution && <p className="mt-2 text-sm"><b>Resolution:</b> {c.resolution}</p>}
          {canWrite && (
            <div className="mt-3 space-y-2">
              <textarea rows={2} value={msg[c.id] ?? ""} onChange={(e) => setMsg({ ...msg, [c.id]: e.target.value })} placeholder="Reply to the user (or internal note)" className={inputCls} />
              <div className="flex flex-wrap gap-2 text-sm">
                <button type="button" onClick={() => msg[c.id]?.trim() && update(c, { message: msg[c.id], status: c.status === "OPEN" ? "IN_PROGRESS" : undefined })} className="rounded-lg bg-brand-800 px-3 py-1.5 font-bold text-white">Send reply</button>
                <button type="button" onClick={() => msg[c.id]?.trim() && update(c, { message: msg[c.id], internal: true })} className="rounded-lg bg-amber-100 px-3 py-1.5 font-bold">Internal note</button>
                <button type="button" onClick={() => update(c, { status: "RESOLVED", resolution: msg[c.id]?.trim() || c.resolution || "Resolved" })} className="rounded-lg bg-mint px-3 py-1.5 font-bold">Mark resolved</button>
                <button type="button" onClick={() => update(c, { status: "CLOSED" })} className="rounded-lg bg-surface px-3 py-1.5 font-bold">Close</button>
              </div>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

// ───────────── Fares ─────────────

interface FareRow { id: string; name: string; vehicleType: string; baseFarePoisha: number; perKmPoisha: number; minimumFarePoisha: number; roundingStepPoisha: number; commissionBps: number; isActive: boolean; isDemo: boolean; legalReference: string | null; version: number; createdAt: string; activatedAt: string | null; operatingArea: { name: string } | null }

function Fares({ canWrite }: { canWrite: boolean }) {
  const { data, error, reload, setError } = useLoad<{ items: FareRow[] }>("/api/admin/fare-configs");
  const [form, setForm] = useState({ vehicleType: "CNG", name: "", base: "40", perKm: "20", minimum: "60", rounding: "1", commission: "10", isDemo: true, legalReference: "" });
  const [busy, setBusy] = useState(false);
  const activate = async (f: FareRow) => {
    if (!window.confirm(`Make "${f.name}" (v${f.version}) the live ${f.vehicleType} fare? New estimates use it straight away.`)) return;
    try {
      await api(`/api/admin/fare-configs/${f.id}/activate`, { method: "POST" });
      reload();
    } catch (e) {
      setError(errMsg(e));
    }
  };
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/api/admin/fare-configs", {
        body: {
          name: form.name || `${form.vehicleType} fares`,
          vehicleType: form.vehicleType,
          baseFarePoisha: Math.round(Number(form.base) * 100),
          perKmPoisha: Math.round(Number(form.perKm) * 100),
          minimumFarePoisha: Math.round(Number(form.minimum) * 100),
          roundingStepPoisha: Math.round(Number(form.rounding) * 100),
          commissionBps: Math.round(Number(form.commission) * 100),
          isDemo: form.isDemo,
          legalReference: form.legalReference.trim() || undefined,
        },
      });
      reload();
    } catch (e2) {
      setError(errMsg(e2));
    } finally {
      setBusy(false);
    }
  };
  const f = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });
  return (
    <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
      <Card>
        <ErrorNote message={error} />
        {!data ? <Spinner /> : (
          <Table head={["Vehicle", "Name / version", "Base", "Per km", "Minimum", "Commission", ""]}>
            {data.items.map((r) => (
              <tr key={r.id} className={r.isActive ? "bg-mint/40" : ""}>
                <td className={td}><b>{r.vehicleType}</b></td>
                <td className={td}>{r.name} <span className="text-muted">v{r.version}</span>{r.isDemo && <> <Badge tone="amber">DEMO</Badge></>}{r.legalReference && <><br /><span className="text-xs text-muted">{r.legalReference}</span></>}</td>
                <td className={td}>{tk(r.baseFarePoisha)}</td>
                <td className={td}>{tk(r.perKmPoisha)}</td>
                <td className={td}>{tk(r.minimumFarePoisha)}</td>
                <td className={td}>{(r.commissionBps / 100).toFixed(1)}%</td>
                <td className={td}>{r.isActive ? <Badge tone="green">LIVE</Badge> : canWrite && <button type="button" onClick={() => activate(r)} className="font-bold text-brand-700">Activate</button>}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {canWrite && (
        <Card>
          <h2 className="font-bold">New fare version</h2>
          <p className="mt-1 text-xs text-muted">Fares are never edited in place — each change is a new version, kept for the record. Amounts in taka.</p>
          <form onSubmit={create} className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <label className="col-span-2 font-semibold">Vehicle<select value={form.vehicleType} onChange={f("vehicleType")} className={inputCls}>{["CNG", "MOTORCYCLE", "NOAH", "HIACE"].map((v) => <option key={v}>{v}</option>)}</select></label>
            <label className="col-span-2 font-semibold">Name<input value={form.name} onChange={f("name")} placeholder="e.g. CNG fares Jan 2027" className={inputCls} /></label>
            <label className="font-semibold">Base ৳<input type="number" step="0.01" min="0" value={form.base} onChange={f("base")} className={inputCls} /></label>
            <label className="font-semibold">Per km ৳<input type="number" step="0.01" min="0" value={form.perKm} onChange={f("perKm")} className={inputCls} /></label>
            <label className="font-semibold">Minimum ৳<input type="number" step="0.01" min="0" value={form.minimum} onChange={f("minimum")} className={inputCls} /></label>
            <label className="font-semibold">Round to ৳<input type="number" step="1" min="0.01" value={form.rounding} onChange={f("rounding")} className={inputCls} /></label>
            <label className="font-semibold">Commission %<input type="number" step="0.5" min="0" max="50" value={form.commission} onChange={f("commission")} className={inputCls} /></label>
            <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={form.isDemo} onChange={(e) => setForm({ ...form, isDemo: e.target.checked })} className="size-5 accent-brand-700" />Demo rates</label>
            {!form.isDemo && <label className="col-span-2 font-semibold">Legal reference (required for live fares)<input value={form.legalReference} onChange={f("legalReference")} placeholder="BRTA notice / approval reference" className={inputCls} /></label>}
            <button disabled={busy} className={`${btnPrimary} col-span-2`}>{busy ? "…" : "Create (inactive)"}</button>
          </form>
        </Card>
      )}
    </div>
  );
}

// ───────────── Finance ─────────────

interface BalanceRow { driverId: string; name: string | null; phone: string; balancePoisha: number; owesPlatform: boolean }

function Finance({ canWrite }: { canWrite: boolean }) {
  const { data, error, reload, setError } = useLoad<{ items: BalanceRow[] }>("/api/admin/driver-balances");
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10));
  const [to, setTo] = useState(today);
  const settle = async (r: BalanceRow) => {
    const amount = window.prompt(`Cash commission received from ${r.name ?? r.phone} (৳, max ${(-r.balancePoisha / 100).toFixed(2)}):`);
    if (!amount) return;
    const reference = window.prompt("Reference (bKash TrxID, receipt no., etc.):");
    if (!reference) return;
    try {
      await api(`/api/admin/drivers/${r.driverId}/commission-settlement`, { body: { amountPoisha: Math.round(Number(amount) * 100), reference, idempotencyKey: crypto.randomUUID() } });
      reload();
    } catch (e) {
      setError(errMsg(e));
    }
  };
  const exportCsv = async () => {
    try {
      const url = await apiBlobUrl(`/api/admin/reports/commission.csv?from=${from}&to=${to}T23:59:59`);
      const link = document.createElement("a");
      link.href = url;
      link.download = `commission-${from}-to-${to}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) {
      setError(errMsg(e));
    }
  };
  return (
    <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
      <Card>
        <h2 className="font-bold">Driver balances</h2>
        <ErrorNote message={error} />
        {!data ? <Spinner /> : data.items.length === 0 ? <p className="mt-3 text-sm text-muted">All balances are settled.</p> : (
          <Table head={["Driver", "Balance", ""]}>
            {data.items.map((r) => (
              <tr key={r.driverId}>
                <td className={td}><b>{r.name ?? "—"}</b><br /><span className="text-muted">{r.phone}</span></td>
                <td className={td}>{r.owesPlatform ? <span className="font-bold text-amber-800">owes {tk(-r.balancePoisha)}</span> : <span className="font-bold text-brand-800">we owe {tk(r.balancePoisha)}</span>}</td>
                <td className={td}>{canWrite && r.owesPlatform && <button type="button" onClick={() => settle(r)} className="font-bold text-brand-700">Record payment</button>}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <Card>
        <h2 className="font-bold">Commission report (CSV)</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <label className="font-semibold">From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputCls} /></label>
          <label className="font-semibold">To<input type="date" value={to} max={today} onChange={(e) => setTo(e.target.value)} className={inputCls} /></label>
        </div>
        <button type="button" onClick={exportCsv} className={`${btnSecondary} mt-3 w-full`}>Download CSV</button>
      </Card>
    </div>
  );
}

// ───────────── Settings ─────────────

function Settings({ canWrite }: { canWrite: boolean }) {
  const { data, error, reload, setError } = useLoad<{ items: { key: string; value: unknown; updatedAt: string }[] }>("/api/admin/settings");
  const value = (k: string) => data?.items.find((i) => i.key === k)?.value;
  const save = async (key: string, v: unknown, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    try {
      await api(`/api/admin/settings/${key}`, { method: "PUT", body: { value: v } });
      reload();
    } catch (e) {
      setError(errMsg(e));
    }
  };
  const support = (value("support_info") ?? {}) as { phone?: string | null; email?: string | null; note?: string | null };
  const [sp, setSp] = useState({ phone: "", email: "" });
  useEffect(() => setSp({ phone: support.phone ?? "", email: support.email ?? "" }), [support.phone, support.email]);
  if (!data) return error ? <ErrorNote message={error} /> : <Spinner />;
  const toggle = (key: string, label: string, help: string, warnOn?: string) => {
    const on = value(key) === true;
    return (
      <div className="flex items-start justify-between gap-4 py-4">
        <div><p className="font-bold">{label}</p><p className="text-sm text-muted">{help}</p></div>
        <button type="button" disabled={!canWrite} onClick={() => save(key, !on, !on ? warnOn : undefined)} className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold ${on ? "bg-brand-800 text-white" : "bg-surface text-ink"}`}>{on ? "ON" : "OFF"}</button>
      </div>
    );
  };
  const num = (key: string, label: string, unit: string, min: number, max: number) => (
    <form key={key} className="flex items-end justify-between gap-4 py-4" onSubmit={(e) => { e.preventDefault(); const v = Number(new FormData(e.currentTarget).get("v")); if (v >= min && v <= max) save(key, v); }}>
      <label className="flex-1 font-bold">{label} <span className="font-normal text-muted">({unit})</span><input name="v" type="number" min={min} max={max} defaultValue={String(value(key) ?? "")} disabled={!canWrite} className={inputCls} /></label>
      {canWrite && <button className={btnSecondary}>Save</button>}
    </form>
  );
  return (
    <Card className="max-w-2xl divide-y divide-line">
      <ErrorNote message={error} />
      {toggle("demo_mode", "Demo mode", "Shows the demo banner and lets testers log in with the on-screen code. Turn off only after the legal checklist is signed off and an SMS gateway is connected.")}
      {toggle("maintenance_mode", "Pause new bookings", "Customers can't book while this is on (maintenance, bad weather, hartal…).", "Pause all new bookings now?")}
      {num("acceptance_countdown_sec", "Driver offer countdown", "seconds", 10, 120)}
      {num("booking_search_timeout_sec", "Stop searching after", "seconds", 60, 1800)}
      {num("match_radius_m", "Find drivers within", "metres", 500, 20000)}
      <form className="space-y-2 py-4" onSubmit={(e) => { e.preventDefault(); save("support_info", { phone: sp.phone || null, email: sp.email || null, note: null }); }}>
        <p className="font-bold">Support contact (shown on the website)</p>
        <input value={sp.phone} onChange={(e) => setSp({ ...sp, phone: e.target.value })} placeholder="Hotline e.g. 01XXXXXXXXX" disabled={!canWrite} className={inputCls} />
        <input value={sp.email} onChange={(e) => setSp({ ...sp, email: e.target.value })} placeholder="support@…" disabled={!canWrite} className={inputCls} />
        {canWrite && <button className={btnSecondary}>Save</button>}
      </form>
    </Card>
  );
}

// ───────────── Audit ─────────────

function Audit() {
  const { data, error } = useLoad<{ items: { id: string; action: string; entityType: string; entityId: string | null; actor: string; ip: string | null; createdAt: string }[] }>("/api/admin/audit-log");
  return (
    <Card>
      <ErrorNote message={error} />
      {!data ? <Spinner /> : (
        <Table head={["When", "Who", "Action", "Record", "IP"]}>
          {data.items.map((r) => (
            <tr key={r.id}>
              <td className={td}>{when(r.createdAt)}</td>
              <td className={td}>{r.actor}</td>
              <td className={`${td} font-mono`}>{r.action}</td>
              <td className={`${td} text-xs text-muted`}>{r.entityType} {r.entityId?.slice(0, 13)}</td>
              <td className={`${td} text-xs text-muted`}>{r.ip ?? ""}</td>
            </tr>
          ))}
        </Table>
      )}
    </Card>
  );
}
