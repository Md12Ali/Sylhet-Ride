"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { normaliseBdMobile } from "@sylhet-ride/core";
import { useI18n } from "@/i18n/I18nProvider";
import { api, ApiError, setAccessToken } from "@/lib/api";
import { Logo } from "@/components/Logo";

function LoginForm() {
  const { t, locale, setLocale } = useI18n();
  const params = useSearchParams();
  const next = params.get("next");
  const [asDriver, setAsDriver] = useState(params.get("role") === "driver");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    if (!normaliseBdMobile(phone)) return setError(t.login.invalidPhone);
    setBusy(true);
    try {
      const r = await api<{ smsSent: boolean }>("/api/auth/otp/request", { body: { phone }, auth: false });
      setNotice(r.smsSent ? null : t.login.smsNotSent); // honest: tell the user when no SMS actually went out
      setStep("code");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.common.error);
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const r = await api<{ accessToken: string }>("/api/auth/otp/verify", {
        body: { phone, code, name: name.trim() || undefined, registerAs: asDriver ? "DRIVER" : "CUSTOMER" },
        auth: false,
      });
      setAccessToken(r.accessToken);
      // Only same-site relative redirects are followed (prevents open-redirect abuse).
      const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
      // Driver and admin dashboards are the next build phase; everyone returns to the site for now.
      window.location.href = safeNext;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.common.error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="grid min-h-dvh place-items-center bg-brand-950 bg-[radial-gradient(50rem_30rem_at_50%_-10%,#10b98140,transparent)] px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center justify-between">
          <a href="/"><Logo light label={t.brand} /></a>
          <button type="button" onClick={() => setLocale(locale === "en" ? "bn" : "en")} className="rounded-full border border-white/30 px-3 py-1.5 text-sm font-semibold text-white">{t.lang.switch}</button>
        </div>
        <div className="rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-lift)] sm:p-8">
          <h1 className="text-2xl font-extrabold text-charcoal">{t.login.title}</h1>
          <p className="mt-2 text-muted">{t.login.subtitle}</p>

          {step === "phone" ? (
            <form onSubmit={sendCode} className="mt-6 space-y-4" noValidate>
              <label className="block">
                <span className="text-sm font-semibold text-ink">{t.login.phone}</span>
                <div className="mt-1.5 flex rounded-xl border-2 border-line focus-within:border-emerald-accent">
                  <span className="grid place-items-center border-r border-line px-3 text-sm font-semibold text-muted">+880</span>
                  <input type="tel" inputMode="tel" autoComplete="tel-national" placeholder={t.login.phonePh} value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-r-xl px-3 py-3 text-lg tracking-wide outline-none" required />
                </div>
              </label>
              <label className="flex items-center gap-3 text-sm font-medium text-ink">
                <input type="checkbox" checked={asDriver} onChange={(e) => setAsDriver(e.target.checked)} className="size-5 accent-brand-700" />
                {t.login.asDriver}
              </label>
              <button disabled={busy} className="w-full rounded-2xl bg-brand-800 py-3.5 font-bold text-white hover:bg-brand-900 disabled:opacity-60">{busy ? "…" : t.login.sendCode}</button>
            </form>
          ) : (
            <form onSubmit={verify} className="mt-6 space-y-4">
              {notice && <p className="rounded-xl bg-tea/30 p-3 text-sm text-brand-950">{notice}</p>}
              <label className="block">
                <span className="text-sm font-semibold text-ink">{t.login.code}</span>
                <input inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="mt-1.5 w-full rounded-xl border-2 border-line px-3 py-3 text-center text-2xl font-bold tracking-[0.5em] outline-none focus:border-emerald-accent" required />
              </label>
              <label className="block">
                <span className="text-sm font-semibold text-ink">{t.login.name}</span>
                <input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="mt-1.5 w-full rounded-xl border-2 border-line px-3 py-3 outline-none focus:border-emerald-accent" />
              </label>
              <button disabled={busy || code.length !== 6} className="w-full rounded-2xl bg-brand-800 py-3.5 font-bold text-white hover:bg-brand-900 disabled:opacity-60">{busy ? "…" : t.login.verify}</button>
              <div className="flex justify-between text-sm font-semibold text-brand-700">
                <button type="button" onClick={() => setStep("phone")}>{t.login.change}</button>
                <button type="button" onClick={() => sendCode()}>{t.login.resend}</button>
              </div>
            </form>
          )}
          {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
