"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import { Logo } from "./Logo";
import { InstallButton } from "./Pwa";
import { homeForRole, rememberedRole, type Role } from "@/lib/api";

export function Navbar() {
  const { t, locale, setLocale } = useI18n();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<Role | null>(null);
  useEffect(() => setRole(rememberedRole()), []);
  const accountHref = role ? homeForRole(role) : "/login";
  const accountLabel = role ? (locale === "bn" ? "আমার অ্যাকাউন্ট" : "My account") : t.nav.login;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const links = [
    { href: "#book", label: t.nav.book },
    { href: "#how", label: t.nav.how },
    { href: "#safety", label: t.nav.safety },
    { href: "#about", label: t.nav.about },
    { href: "#contact", label: t.nav.contact },
  ];
  const solid = scrolled || open;

  return (
    <header className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${solid ? "bg-white/95 shadow-[0_1px_0_var(--color-line)] backdrop-blur" : "bg-transparent"}`}>
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6" aria-label="Main">
        <a href="/" aria-label={t.nav.home}>
          <Logo light={!solid} label={t.brand} />
        </a>

        <ul className="hidden items-center gap-1 lg:flex">
          {links.map((l) => (
            <li key={l.href}>
              <a href={l.href} className={`rounded-full px-3.5 py-2 text-sm font-medium transition ${solid ? "text-ink hover:bg-surface" : "text-white/85 hover:bg-white/10 hover:text-white"}`}>
                {l.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLocale(locale === "en" ? "bn" : "en")}
            aria-label={t.lang.label}
            className={`rounded-full border px-3 py-1.5 text-sm font-semibold transition ${solid ? "border-line text-brand-800 hover:bg-mint" : "border-white/30 text-white hover:bg-white/10"}`}
          >
            {t.lang.switch}
          </button>
          <a href={accountHref} className="hidden rounded-full bg-emerald-accent px-4 py-2 text-sm font-semibold text-brand-950 shadow-sm transition hover:brightness-105 sm:inline-block">
            {accountLabel}
          </a>
          <button
            type="button"
            className={`grid size-10 place-items-center rounded-full lg:hidden ${solid ? "text-charcoal" : "text-white"}`}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label="Menu"
            onClick={() => setOpen((o) => !o)}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </nav>

      {open && (
        <div id="mobile-menu" className="border-t border-line bg-white px-4 pb-5 lg:hidden">
          <ul className="flex flex-col py-2">
            {links.map((l) => (
              <li key={l.href}>
                <a href={l.href} onClick={() => setOpen(false)} className="block rounded-xl px-3 py-3 text-base font-medium text-ink hover:bg-surface">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
          <a href={accountHref} className="block rounded-xl bg-brand-800 px-4 py-3 text-center font-semibold text-white">
            {role ? accountLabel : `${t.nav.login} / ${t.nav.register}`}
          </a>
          <InstallButton className="mt-2 block w-full rounded-xl bg-emerald-accent px-4 py-3 text-center font-semibold text-brand-950" />
          {!role && (
            <a href="/login?role=driver" className="mt-2 block rounded-xl border border-line px-4 py-3 text-center font-semibold text-brand-800">
              {locale === "bn" ? "চালক হিসেবে যোগ দিন" : "Drive with Sylhet Ride"}
            </a>
          )}
        </div>
      )}
    </header>
  );
}
