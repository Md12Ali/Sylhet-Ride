"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { toBengaliDigits } from "@sylhet-ride/core";
import { dictionaries, type Dictionary, type Locale } from "./dictionary";

interface I18nValue {
  locale: Locale;
  t: Dictionary;
  setLocale: (l: Locale) => void;
  /** Formats digits for the current language (Bangla digits in বাংলা). */
  num: (n: string | number) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

/** Bangla first: most passengers and drivers in Sylhet read Bangla. English is one tap away. */
export function I18nProvider({ children, initialLocale = "bn" }: { children: ReactNode; initialLocale?: Locale }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("sr_locale");
      if (saved === "bn" || saved === "en") setLocaleState(saved);
    } catch {
      /* storage unavailable — keep default */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    try {
      localStorage.setItem("sr_locale", l);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo<I18nValue>(
    () => ({ locale, t: dictionaries[locale], setLocale, num: (n) => (locale === "bn" ? toBengaliDigits(n) : String(n)) }),
    [locale, setLocale],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}
