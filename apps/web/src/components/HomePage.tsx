"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import type { Place } from "@/lib/places";
import type { DistrictHQ } from "@sylhet-ride/core";
import type { VehicleTypeCode } from "@/lib/api";
import { BookingCard, type RoutePoint } from "./BookingCard";
import { Navbar } from "./Navbar";
import { AboutContact, Benefits, Destinations, Faq, HowItWorks, Safety, Vehicles } from "./Sections";
import { Footer } from "./Footer";

export function HomePage({ demoMode = true }: { demoMode?: boolean }) {
  const { t, locale } = useI18n();
  const [destination, setDestination] = useState<RoutePoint | null>(null);
  const [vehicle, setVehicle] = useState<VehicleTypeCode | null>(null);

  // "Ride here" from a saved place: /?to=lat,lng&label=Home#book
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const [lat, lng] = (q.get("to") ?? "").split(",").map(Number);
    if (lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      setDestination({ lat, lng, label: (q.get("label") ?? "").slice(0, 60) || `${lat.toFixed(4)}, ${lng.toFixed(4)}` });
    }
  }, []);

  const pickDestination = (p: Place) => {
    setDestination({ lat: p.lat, lng: p.lng, label: locale === "bn" ? p.bn : p.en });
    document.getElementById("book")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const pickIntercity = (d: DistrictHQ) => {
    setVehicle("NOAH");
    setDestination({ lat: d.lat, lng: d.lng, label: locale === "bn" ? d.bn : d.en });
    document.getElementById("book")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <>
      <Navbar />
      <main>
        <section className="relative overflow-hidden bg-brand-950 pt-16">
          {/* layered background: deep green, soft emerald glow, tea-garden contour lines */}
          <div aria-hidden className="absolute inset-0 bg-[radial-gradient(60rem_40rem_at_80%_-10%,#10b98155,transparent),radial-gradient(40rem_30rem_at_-10%_110%,#c7e66b26,transparent)]" />
          <svg aria-hidden className="absolute inset-x-0 bottom-0 h-64 w-full opacity-[0.12]" preserveAspectRatio="none" viewBox="0 0 1200 200">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <path key={i} d={`M0 ${60 + i * 24} C 200 ${20 + i * 24}, 400 ${100 + i * 24}, 600 ${60 + i * 24} S 1000 ${20 + i * 24}, 1200 ${60 + i * 24}`} fill="none" stroke="#c7e66b" strokeWidth="1.5" />
            ))}
          </svg>

          {demoMode && (
            <div className="relative border-b border-tea/20 bg-tea/10 px-4 py-2 text-center text-xs font-medium text-tea sm:text-sm">{t.demo}</div>
          )}

          <div className="relative mx-auto grid max-w-6xl items-start gap-10 px-4 pt-12 pb-16 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:pt-20 lg:pb-24">
            <div className="lg:pt-8">
              <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold text-emerald-accent ring-1 ring-white/15">
                <span className="size-2 rounded-full bg-emerald-accent" />
                {t.hero.eyebrow}
              </p>
              <h1 className={`mt-5 font-extrabold tracking-tight text-balance text-white ${locale === "bn" ? "text-4xl leading-[1.25] sm:text-5xl" : "text-4xl leading-[1.05] sm:text-6xl"}`}>
                {t.hero.title}
              </h1>
              <p className="mt-5 max-w-xl text-lg text-white/75 sm:text-xl">{t.hero.subtitle}</p>
              <p className="mt-4 text-base font-bold tracking-wide text-tea">{t.tagline}</p>

              <ul className="mt-10 grid max-w-xl gap-3 sm:grid-cols-3">
                {[t.hero.stat1, t.hero.stat2, t.hero.stat3].map((s) => (
                  <li key={s} className="rounded-2xl bg-white/[0.07] px-4 py-3 text-sm font-medium text-white/85 ring-1 ring-white/10">{s}</li>
                ))}
              </ul>
              <div aria-hidden className="road-lines mt-10 hidden h-[3px] max-w-md rounded lg:block" />
            </div>

            <BookingCard externalDestination={destination} externalVehicle={vehicle} />
          </div>
        </section>

        <Vehicles onIntercity={pickIntercity} />
        <HowItWorks />
        <Benefits />
        <Destinations onPick={pickDestination} />
        <Safety />
        <Faq />
        <AboutContact />
      </main>
      <Footer />

      {/* Mobile: persistent booking shortcut */}
      <a href="#book" className="fixed inset-x-4 bottom-4 z-40 rounded-2xl bg-brand-800 py-3.5 text-center font-bold text-white shadow-[var(--shadow-lift)] sm:hidden">
        {t.nav.book}
      </a>
    </>
  );
}
