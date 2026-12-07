"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import { VEHICLES, VEHICLE_TYPES, type DistrictHQ } from "@sylhet-ride/core";
import type { VehicleTypeCode } from "@/lib/api";
import { CITY_PLACES, INTERCITY_PLACES, TOURIST_PLACES, UPAZILAS, type Place } from "@/lib/places";
import { VehicleIcon } from "./VehicleIcon";
import { LogoMark } from "./Logo";

function SectionHead({ eyebrow, title, subtitle, light }: { eyebrow?: string; title: string; subtitle?: string; light?: boolean }) {
  return (
    <div className="max-w-2xl">
      {eyebrow && <p className={`text-sm font-bold tracking-wide uppercase ${light ? "text-emerald-accent" : "text-brand-700"}`}>{eyebrow}</p>}
      <h2 className={`mt-2 text-3xl font-extrabold tracking-tight text-balance sm:text-4xl ${light ? "text-white" : "text-charcoal"}`}>{title}</h2>
      {subtitle && <p className={`mt-3 text-lg ${light ? "text-white/75" : "text-muted"}`}>{subtitle}</p>}
    </div>
  );
}

const STEP_ICONS = [
  <path key="a" d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />,
  <path key="b" d="M4 6h16v12H4zM4 10h16M8 15h3" />,
  <path key="c" d="M12 3l7 3v6c0 4.4-3 7.7-7 9-4-1.3-7-4.6-7-9V6zm-3 9 2 2 4-4" />,
  <path key="d" d="M3 7h18v10H3zM7 12h.01M17 12h.01M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />,
];

export function HowItWorks() {
  const { t, num } = useI18n();
  return (
    <section id="how" className="scroll-mt-20 py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHead title={t.how.title} subtitle={t.how.subtitle} />
        <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {t.how.steps.map((s, i) => (
            <li key={s.t} className="relative rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-card)] ring-1 ring-black/5">
              <span className="absolute top-5 right-5 text-4xl font-black text-mint">{num(i + 1)}</span>
              <span className="grid size-12 place-items-center rounded-2xl bg-brand-800 text-white">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden>{STEP_ICONS[i]}</svg>
              </span>
              <h3 className="mt-5 text-lg font-bold text-charcoal">{s.t}</h3>
              <p className="mt-2 text-[0.95rem] leading-relaxed text-muted">{s.d}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Check() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" className="mt-0.5 shrink-0" aria-hidden>
      <circle cx="12" cy="12" r="11" fill="#10b981" opacity="0.18" />
      <path d="m7.5 12.5 3 3 6-6.5" fill="none" stroke="#047a4b" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Benefits() {
  const { t } = useI18n();
  return (
    <section className="bg-white py-20 sm:py-24">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 sm:px-6 lg:grid-cols-2">
        <div className="rounded-[var(--radius-card)] bg-surface p-8 ring-1 ring-black/5">
          <h2 className="text-2xl font-extrabold text-charcoal">{t.benefits.customerTitle}</h2>
          <ul className="mt-6 space-y-4">
            {t.benefits.customer.map((b) => (
              <li key={b} className="flex gap-3 text-ink"><Check />{b}</li>
            ))}
          </ul>
        </div>
        <div className="relative overflow-hidden rounded-[var(--radius-card)] bg-brand-900 p-8 text-white">
          <div aria-hidden className="absolute -right-10 -bottom-10 opacity-15"><LogoMark size={220} /></div>
          <h2 className="relative text-2xl font-extrabold">{t.benefits.driverTitle}</h2>
          <ul className="relative mt-6 space-y-4">
            {t.benefits.driver.map((b) => (
              <li key={b} className="flex gap-3 text-white/90">
                <svg width="20" height="20" viewBox="0 0 24 24" className="mt-0.5 shrink-0" aria-hidden><path d="m7.5 12.5 3 3 6-6.5" fill="none" stroke="#c7e66b" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                {b}
              </li>
            ))}
          </ul>
          <a href="/login?role=driver" className="relative mt-8 inline-block rounded-full bg-tea px-5 py-3 text-sm font-bold text-brand-950 hover:brightness-105">{t.benefits.driverCta}</a>
        </div>
      </div>
    </section>
  );
}

const SAFETY_ICONS = [
  "M12 3l7 3v6c0 4.4-3 7.7-7 9-4-1.3-7-4.6-7-9V6z",
  "M4 16V9l3-4h10l3 4v7M4 16h16M7 16v2m10-2v2M8 12h2m4 0h2",
  "M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm12 7a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4",
  "M9 4h6l1 2h3v15H5V6h3zM9 12h6m-6 4h4",
  "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 5v6m0 4h.01",
  "M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z",
];

export function Safety() {
  const { t } = useI18n();
  return (
    <section id="safety" className="scroll-mt-20 bg-brand-950 py-20 text-white sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHead title={t.safety.title} subtitle={t.safety.subtitle} light />
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {t.safety.items.map((s, i) => (
            <div key={s.t} className="rounded-[var(--radius-card)] bg-white/[0.06] p-6 ring-1 ring-white/10 transition hover:bg-white/[0.09]">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={SAFETY_ICONS[i]} /></svg>
              <h3 className="mt-4 text-lg font-bold">{s.t}</h3>
              <p className="mt-2 text-white/70">{s.d}</p>
            </div>
          ))}
        </div>
        <p className="mt-8 max-w-3xl rounded-2xl border border-tea/30 bg-tea/10 p-4 text-sm text-white/85">{t.safety.note}</p>
      </div>
    </section>
  );
}

export function Vehicles({ onIntercity }: { onIntercity: (d: DistrictHQ) => void }) {
  const { t, locale, num } = useI18n();
  return (
    <section className="bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHead title={t.vehicles.sectionTitle} subtitle={t.vehicles.sectionSubtitle} />
        <div className="mt-10 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {VEHICLE_TYPES.map((v) => {
            const info = VEHICLES[v];
            const far = info.coverage === "NATIONWIDE";
            return (
              <div key={v} className={`rounded-[var(--radius-card)] p-5 ring-1 ${far ? "bg-brand-900 text-white ring-white/10" : "bg-surface text-charcoal ring-black/5"}`}>
                <span className={far ? "text-tea" : "text-brand-700"}><VehicleIcon type={v as VehicleTypeCode} size={64} /></span>
                <h3 className="mt-3 text-xl font-extrabold">{locale === "bn" ? info.bn : info.en}</h3>
                <p className={`text-sm ${far ? "text-white/70" : "text-muted"}`}>{num(info.seats)} {info.seats === 1 ? t.vehicles.seat : t.vehicles.seats}</p>
                <p className={`mt-3 text-sm ${far ? "text-white/85" : "text-ink"}`}>{locale === "bn" ? info.descriptionBn : info.descriptionEn}</p>
                <p className={`mt-3 inline-block rounded-full px-2.5 py-1 text-xs font-bold ${far ? "bg-tea text-brand-950" : "bg-mint text-brand-900"}`}>{far ? t.vehicles.nationwide : t.vehicles.district}</p>
              </div>
            );
          })}
        </div>

        <h3 className="mt-12 text-sm font-bold tracking-wide text-brand-700 uppercase">{t.vehicles.popularIntercity}</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {INTERCITY_PLACES.map((d) => (
            <button key={d.id} type="button" onClick={() => onIntercity(d)} className="rounded-full bg-surface px-4 py-2 text-sm font-semibold text-ink ring-1 ring-black/5 hover:bg-mint hover:text-brand-900">
              {locale === "bn" ? `সিলেট → ${d.bn}` : `Sylhet → ${d.en}`}
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm text-muted">{t.vehicles.allDistricts}</p>
      </div>
    </section>
  );
}

export function Destinations({ onPick }: { onPick: (p: Place) => void }) {
  const { t, locale } = useI18n();
  const name = (p: Place) => (locale === "bn" ? p.bn : p.en);
  return (
    <section className="py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHead title={t.places.title} subtitle={t.places.subtitle} />

        <h3 className="mt-10 text-sm font-bold tracking-wide text-brand-700 uppercase">{t.places.tourist}</h3>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          {TOURIST_PLACES.map((p) => (
            <button key={p.id} type="button" onClick={() => onPick(p)} className="group relative overflow-hidden rounded-2xl bg-brand-900 p-4 text-left text-white shadow-[var(--shadow-card)] transition hover:-translate-y-0.5">
              <svg aria-hidden className="absolute -right-4 -bottom-6 h-24 w-40 opacity-25" viewBox="0 0 160 96"><path d="M0 96 40 40l22 26 30-50 68 80z" fill="#c7e66b" /></svg>
              <span className="relative block text-lg font-bold leading-snug">{name(p)}</span>
              <span className="relative mt-1 block text-xs text-white/70">{locale === "bn" ? p.upazilaBn : p.upazila}</span>
              <span className="relative mt-4 inline-block text-xs font-semibold text-tea">{t.booking.setDestination} →</span>
            </button>
          ))}
        </div>

        <h3 className="mt-10 text-sm font-bold tracking-wide text-brand-700 uppercase">{t.places.city}</h3>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
          {CITY_PLACES.map((p) => (
            <button key={p.id} type="button" onClick={() => onPick(p)} className="rounded-2xl bg-white p-4 text-left shadow-[var(--shadow-card)] ring-1 ring-black/5 transition hover:-translate-y-0.5 hover:ring-brand-600/40">
              <span className="block font-semibold leading-snug text-charcoal">{name(p)}</span>
              <span className="mt-2 inline-block text-xs font-semibold text-muted">{t.booking.setDestination} →</span>
            </button>
          ))}
        </div>

        <h3 className="mt-10 text-sm font-bold tracking-wide text-brand-700 uppercase">{t.places.upazilas}</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {UPAZILAS.map((p) => (
            <button key={p.id} type="button" onClick={() => onPick(p)} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-ink shadow-[var(--shadow-card)] ring-1 ring-black/5 hover:bg-mint hover:text-brand-900">
              {name(p)}
            </button>
          ))}
        </div>
        <p className="mt-4 text-sm text-muted">{t.places.villagesNote}</p>
      </div>
    </section>
  );
}

export function Faq() {
  const { t } = useI18n();
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section className="bg-white py-20 sm:py-24">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.6fr]">
        <SectionHead title={t.faq.title} />
        <div className="divide-y divide-line rounded-[var(--radius-card)] ring-1 ring-line">
          {t.faq.items.map((f, i) => (
            <div key={f.q}>
              <h3>
                <button type="button" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-semibold text-charcoal">
                  {f.q}
                  <span className={`grid size-7 shrink-0 place-items-center rounded-full bg-surface text-brand-800 transition ${open === i ? "rotate-45" : ""}`} aria-hidden>+</span>
                </button>
              </h3>
              {open === i && <p className="px-5 pb-5 text-muted">{f.a}</p>}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function AboutContact() {
  const { t, num } = useI18n();
  // Support contact comes from the admin settings, so staff can change it without a code change.
  const [support, setSupport] = useState<{ phone?: string | null; email?: string | null } | null>(null);
  useEffect(() => {
    fetch("/api/public/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((c: { support?: { phone?: string | null; email?: string | null } | null } | null) => setSupport(c?.support ?? null))
      .catch(() => undefined);
  }, []);
  const rows: [string, string | null, string | null][] = [
    [t.contact.phone, support?.phone ? num(support.phone) : null, support?.phone ? `tel:${support.phone}` : null],
    [t.contact.email, support?.email ?? null, support?.email ? `mailto:${support.email}` : null],
    [t.contact.address, null, null],
  ];
  return (
    <section className="py-20 sm:py-24">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 sm:px-6 lg:grid-cols-2">
        <div id="about" className="scroll-mt-24 rounded-[var(--radius-card)] bg-white p-8 shadow-[var(--shadow-card)] ring-1 ring-black/5">
          <h2 className="text-2xl font-extrabold text-charcoal">{t.about.title}</h2>
          <p className="mt-4 text-lg leading-relaxed text-ink">{t.about.body}</p>
        </div>
        <div id="contact" className="scroll-mt-24 rounded-[var(--radius-card)] bg-white p-8 shadow-[var(--shadow-card)] ring-1 ring-black/5">
          <h2 className="text-2xl font-extrabold text-charcoal">{t.contact.title}</h2>
          <dl className="mt-5 divide-y divide-line">
            {rows.map(([label, value, href]) => (
              <div key={label} className="flex justify-between gap-4 py-3">
                <dt className="font-medium text-ink">{label}</dt>
                {value && href ? (
                  <dd><a href={href} className="font-semibold text-brand-700">{value}</a></dd>
                ) : (
                  <dd className="rounded-full bg-surface px-3 py-0.5 text-sm text-muted">{t.contact.placeholder}</dd>
                )}
              </div>
            ))}
            <div className="flex justify-between gap-4 py-3">
              <dt className="font-medium text-ink">{t.contact.emergency}</dt>
              <dd><a href="tel:999" className="font-extrabold text-red-700">{num("999")}</a></dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}
