"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import { api, rememberedRole, restoreSession } from "@/lib/api";
import { CITY_PLACES, INTERCITY_PLACES, TOURIST_PLACES, UPAZILAS, type Place } from "@/lib/places";

interface MyPlace { label: string; lat: number; lng: number; saved?: boolean }
const RECENT_KEY = "sr_recent_places";

function readRecent(): MyPlace[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as MyPlace[];
    return Array.isArray(v) ? v.filter((p) => typeof p.lat === "number" && typeof p.lng === "number" && typeof p.label === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
}

/** Remembers the last few places picked on this device (like Uber's recent destinations). */
function rememberRecent(p: MyPlace) {
  try {
    const next = [{ label: p.label, lat: p.lat, lng: p.lng }, ...readRecent().filter((r) => Math.abs(r.lat - p.lat) > 1e-4 || Math.abs(r.lng - p.lng) > 1e-4)].slice(0, 6);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable */
  }
}

export interface PlaceHit {
  id: string;
  name: string;
  context: string | null;
  lat: number;
  lng: number;
  kind: string;
  source: "gazetteer" | "osm";
}

/**
 * Search any place in Sylhet District: built-in upazilas/unions/landmarks plus live
 * OpenStreetMap results (villages, bazaars, mosques, schools…) from the API.
 */
export function PlaceSearch(props: {
  id: string;
  placeholder: string;
  onSelect: (p: { lat: number; lng: number; label: string }) => void;
  /** "bd" = anywhere in Bangladesh (Noah / Hiace destinations). */
  scope?: "sylhet" | "bd";
  /** Pickup only: shows a "Current location" row at the top, as Uber / Bolt do. */
  onUseCurrent?: () => void;
  autoFocus?: boolean;
}) {
  const scope = props.scope ?? "sylhet";
  const { t, locale } = useI18n();
  const listId = useId();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hits, setHits] = useState<PlaceHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);
  const [mine, setMine] = useState<MyPlace[]>([]);
  const loadedMine = useRef(false);

  // Saved places (logged-in customers) + recent picks on this device, loaded the first time the list opens.
  useEffect(() => {
    if (!open || loadedMine.current) return;
    loadedMine.current = true;
    const recent = readRecent();
    setMine(recent);
    if (rememberedRole() === "CUSTOMER") {
      restoreSession()
        .then((ok) => (ok ? api<{ items: { label: string; lat: number; lng: number }[] }>("/api/customers/me/places") : null))
        .then((r) => r && setMine([...r.items.map((p) => ({ ...p, saved: true })), ...recent]))
        .catch(() => undefined);
    }
  }, [open]);

  const select = (p: { lat: number; lng: number; label: string }) => {
    rememberRecent(p);
    props.onSelect(p);
  };

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  // Debounced search so typing doesn't flood the geocoder.
  useEffect(() => {
    setActive(-1);
    if (q.trim().length < 2) {
      setHits([]);
      setNote(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const h = setTimeout(async () => {
      try {
        const r = await api<{ results: PlaceHit[]; osmAvailable: boolean }>(`/api/places/search?q=${encodeURIComponent(q.trim())}&lang=${locale}&scope=${scope}`, { auth: false });
        if (cancelled) return;
        setHits(r.results);
        setNote(r.results.length === 0 ? t.places.noResults : r.osmAvailable ? null : t.places.limited);
      } catch {
        if (!cancelled) setNote(t.places.searchError);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(h);
    };
  }, [q, locale, scope, t.places]);

  const pickHit = (h: PlaceHit) => {
    select({ lat: h.lat, lng: h.lng, label: h.context ? `${h.name}, ${h.context.split(",")[0]}` : h.name });
    setQ("");
    setOpen(false);
  };
  const pickPlace = (p: Place) => {
    select({ lat: p.lat, lng: p.lng, label: locale === "bn" ? p.bn : p.en });
    setOpen(false);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (!hits.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(hits.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      pickHit(hits[active]!);
    } else if (e.key === "Escape") setOpen(false);
  };

  const name = (p: Place) => (locale === "bn" ? p.bn : p.en);
  const showQuick = open && q.trim().length < 2;

  return (
    <div ref={boxRef} className="relative">
      <input
        id={props.id}
        type="search"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        placeholder={props.placeholder}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKey}
        autoFocus={props.autoFocus}
        className="w-full bg-transparent text-[16px] font-medium text-charcoal outline-none placeholder:text-muted/80"
      />

      {open && (
        <div id={listId} role="listbox" className="absolute top-full right-0 -left-10 z-[600] mt-3 max-h-80 overflow-y-auto rounded-2xl bg-white p-2 shadow-[var(--shadow-lift)] ring-1 ring-black/10">
          {props.onUseCurrent && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setOpen(false);
                props.onUseCurrent!();
              }}
              className="mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-mint"
            >
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-blue-600 text-white" aria-hidden>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M21 3 3 10.5l7.5 2.9L13.4 21z" /></svg>
              </span>
              <span className="text-sm font-semibold text-charcoal">{t.booking.useCurrent}</span>
            </button>
          )}
          {showQuick ? (
            <>
              {mine.length > 0 && (
                <div className="py-1">
                  <p className="px-3 pt-1 pb-1 text-[0.7rem] font-bold tracking-wide text-brand-700 uppercase">{locale === "bn" ? "আপনার জায়গা" : "Your places"}</p>
                  {mine.map((m, i) => (
                    <button key={`${m.label}-${i}`} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { select({ lat: m.lat, lng: m.lng, label: m.label }); setOpen(false); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-mint">
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-surface text-brand-700" aria-hidden>{m.saved ? "★" : "↺"}</span>
                      <span className="truncate text-sm font-semibold text-charcoal">{m.label}</span>
                    </button>
                  ))}
                </div>
              )}
              {scope === "bd" && (
                <div className="py-1">
                  <p className="px-3 pt-1 pb-1.5 text-[0.7rem] font-bold tracking-wide text-brand-700 uppercase">{t.vehicles.popularIntercity}</p>
                  <div className="flex flex-wrap gap-1.5 px-2">
                    {INTERCITY_PLACES.map((d) => (
                      <button key={d.id} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { props.onSelect({ lat: d.lat, lng: d.lng, label: locale === "bn" ? d.bn : d.en }); setOpen(false); }} className="rounded-full bg-mint px-3 py-1.5 text-sm font-semibold text-brand-900 hover:brightness-95">
                        {locale === "bn" ? d.bn : d.en}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="py-1">
                <p className="px-3 pt-1 pb-1.5 text-[0.7rem] font-bold tracking-wide text-brand-700 uppercase">{t.places.categories}</p>
                <div className="flex flex-wrap gap-1.5 px-2">
                  {(["hospital", "airport", "station", "hotel"] as const).map((k) => (
                    <button key={k} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setQ(k)} className="rounded-full border border-brand-700/25 bg-white px-3 py-1.5 text-sm font-semibold text-brand-800 hover:bg-mint">
                      {t.places.cats[k]}
                    </button>
                  ))}
                </div>
              </div>
              <QuickGroup title={t.places.city} items={CITY_PLACES} name={name} onPick={pickPlace} />
              <QuickGroup title={t.places.tourist} items={TOURIST_PLACES} name={name} onPick={pickPlace} />
              <QuickGroup title={t.places.upazilas} items={UPAZILAS} name={name} onPick={pickPlace} />
              <p className="px-3 pt-2 pb-1 text-xs text-muted">{scope === "bd" ? t.vehicles.allDistricts : t.places.typeHint}</p>
            </>
          ) : (
            <>
              {loading && hits.length === 0 && <p className="px-3 py-3 text-sm text-muted">{t.places.searching}</p>}
              {hits.map((h, i) => (
                <button
                  key={h.id}
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pickHit(h)}
                  className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left ${i === active ? "bg-mint" : "hover:bg-surface"}`}
                >
                  <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-surface text-brand-700" aria-hidden>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12zm0-9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z" /></svg>
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-charcoal">{h.name}</span>
                    {h.context && <span className="block truncate text-xs text-muted">{h.context}</span>}
                  </span>
                </button>
              ))}
              {note && <p className="px-3 py-2 text-xs text-muted">{note}</p>}
              <p className="px-3 pt-2 pb-1 text-[0.7rem] text-muted/80">{t.places.osmCredit}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function QuickGroup({ title, items, name, onPick }: { title: string; items: Place[]; name: (p: Place) => string; onPick: (p: Place) => void }) {
  return (
    <div className="py-1">
      <p className="px-3 pt-1 pb-1.5 text-[0.7rem] font-bold tracking-wide text-brand-700 uppercase">{title}</p>
      <div className="flex flex-wrap gap-1.5 px-2">
        {items.map((p) => (
          <button key={p.id} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(p)} className="rounded-full bg-surface px-3 py-1.5 text-sm font-medium text-ink hover:bg-mint">
            {name(p)}
          </button>
        ))}
      </div>
    </div>
  );
}
