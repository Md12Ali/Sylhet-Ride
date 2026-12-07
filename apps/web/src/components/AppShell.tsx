"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useApp } from "@/i18n/app-dictionary";
import { api, homeForRole, logout, rememberRole, restoreSession, type Role, type SessionUser } from "@/lib/api";
import { Logo } from "./Logo";
import { InstallButton } from "./Pwa";

/**
 * Restores the session from the refresh cookie and loads the signed-in user.
 * Not signed in → sent to /login and brought back here afterwards.
 */
export function useSession(required?: Role) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "wrong-role">("loading");
  useEffect(() => {
    let alive = true;
    (async () => {
      const ok = await restoreSession();
      if (!ok) {
        const here = window.location.pathname + window.location.search;
        window.location.href = `/login?next=${encodeURIComponent(here)}${required === "DRIVER" ? "&role=driver" : ""}`;
        return;
      }
      try {
        const { user: u } = await api<{ user: SessionUser }>("/api/auth/me");
        if (!alive) return;
        rememberRole(u.role);
        setUser(u);
        setState(required && u.role !== required ? "wrong-role" : "ready");
      } catch {
        window.location.href = "/login";
      }
    })();
    return () => {
      alive = false;
    };
  }, [required]);
  return { user, state };
}

export function AppShell({ user, children, wide }: { user: SessionUser | null; children: ReactNode; wide?: boolean }) {
  const { a, t, locale, setLocale } = useApp();
  const links: { href: string; label: string }[] =
    user?.role === "DRIVER"
      ? [{ href: "/driver", label: a.nav.driver }]
      : user?.role === "ADMIN"
        ? [{ href: "/admin", label: a.nav.admin }]
        : [
            { href: "/#book", label: a.nav.bookRide },
            { href: "/account", label: a.nav.account },
          ];
  return (
    <div className="min-h-dvh bg-surface">
      <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur">
        <nav className={`mx-auto flex h-14 items-center justify-between gap-2 px-4 ${wide ? "max-w-7xl" : "max-w-5xl"}`}>
          <a href={user ? homeForRole(user.role) : "/"} aria-label={a.nav.home}>
            <Logo label={t.brand} />
          </a>
          <div className="flex items-center gap-1 sm:gap-2">
            <InstallButton />
            {links.map((l) => (
              <a key={l.href} href={l.href} className="hidden rounded-full px-3 py-1.5 text-sm font-semibold text-ink hover:bg-surface sm:inline-block">
                {l.label}
              </a>
            ))}
            <button type="button" onClick={() => setLocale(locale === "en" ? "bn" : "en")} className="rounded-full border border-line px-3 py-1.5 text-sm font-semibold text-brand-800 hover:bg-mint">
              {t.lang.switch}
            </button>
            {user && (
              <button type="button" onClick={() => logout()} className="rounded-full px-3 py-1.5 text-sm font-semibold text-muted hover:bg-surface">
                {a.nav.logout}
              </button>
            )}
          </div>
        </nav>
      </header>
      <main className={`mx-auto px-4 py-6 sm:py-8 ${wide ? "max-w-7xl" : "max-w-5xl"}`}>{children}</main>
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)] ${className}`}>{children}</section>;
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="grid place-items-center py-16 text-muted" role="status">
      <span className="size-8 animate-spin rounded-full border-4 border-mint border-t-brand-700" />
      {label && <p className="mt-3 text-sm">{label}</p>}
    </div>
  );
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">
      {message}
    </p>
  );
}

export function Badge({ children, tone = "gray" }: { children: ReactNode; tone?: "green" | "amber" | "red" | "gray" | "blue" }) {
  const tones = { green: "bg-mint text-brand-900", amber: "bg-amber-100 text-amber-900", red: "bg-red-100 text-red-800", gray: "bg-surface text-ink", blue: "bg-blue-100 text-blue-900" };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${tones[tone]}`}>{children}</span>;
}

export function statusTone(status: string): "green" | "amber" | "red" | "gray" | "blue" {
  if (["TRIP_COMPLETED", "APPROVED", "VERIFIED", "PAID", "CASH_CONFIRMED", "RESOLVED", "ACTIVE"].includes(status)) return "green";
  if (["CANCELLED", "REJECTED", "SUSPENDED", "FAILED"].includes(status)) return "red";
  if (["SEARCHING", "SUBMITTED", "UNDER_REVIEW", "PENDING", "MORE_INFO_REQUIRED", "OPEN", "AWAITING_CASH", "IN_PROGRESS"].includes(status)) return "amber";
  if (["SCHEDULED", "DRIVER_ACCEPTED", "DRIVER_ARRIVING", "DRIVER_ARRIVED", "TRIP_STARTED"].includes(status)) return "blue";
  return "gray";
}

/** Bangladesh time, whatever the viewer's own clock is set to. */
export function fmtDhaka(d: string | Date | null | undefined, locale: "en" | "bn", withTime = true) {
  if (!d) return "—";
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", { timeZone: "Asia/Dhaka", dateStyle: "medium", ...(withTime ? { timeStyle: "short" } : {}) }).format(new Date(d));
}

export const inputCls = "mt-1.5 w-full rounded-xl border-2 border-line bg-white px-3 py-2.5 outline-none focus:border-emerald-accent";
export const btnPrimary = "rounded-2xl bg-brand-800 px-5 py-3 font-bold text-white hover:bg-brand-900 disabled:cursor-not-allowed disabled:opacity-50";
export const btnSecondary = "rounded-2xl border-2 border-line bg-white px-5 py-3 font-bold text-ink hover:bg-surface disabled:opacity-50";
