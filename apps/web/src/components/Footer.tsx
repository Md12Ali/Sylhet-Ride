"use client";

import { useI18n } from "@/i18n/I18nProvider";
import { Logo } from "./Logo";

export function Footer() {
  const { t, num } = useI18n();
  return (
    <footer className="bg-charcoal pt-14 pb-24 text-white/70 sm:pb-10">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <Logo light label={t.brand} />
            <p className="mt-4 font-semibold text-white">{t.tagline}</p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-10 gap-y-2 text-sm">
            <a href="#book" className="hover:text-white">{t.nav.book}</a>
            <a href="/terms" className="hover:text-white">{t.footer.terms}</a>
            <a href="#how" className="hover:text-white">{t.nav.how}</a>
            <a href="/privacy" className="hover:text-white">{t.footer.privacy}</a>
            <a href="#safety" className="hover:text-white">{t.nav.safety}</a>
            <a href="/cancellation" className="hover:text-white">{t.footer.cancellation}</a>
          </nav>
        </div>
        <p className="mt-10 border-t border-white/10 pt-6 text-xs">{t.footer.placeholderNote}</p>
        <p className="mt-2 text-xs">© {num(new Date().getFullYear())} {t.brand}. {t.footer.rights}</p>
      </div>
    </footer>
  );
}
