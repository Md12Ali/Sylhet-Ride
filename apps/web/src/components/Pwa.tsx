"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/i18n/I18nProvider";

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();

/** Registers the service worker (installable app + offline page) and remembers the browser's install prompt. */
export function PwaRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator && window.location.protocol === "https:") {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    const onPrompt = (e: Event) => {
      e.preventDefault();
      deferred = e as InstallEvent;
      listeners.forEach((l) => l());
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);
  return null;
}

/** "Install app" button — only shown when the browser offers installation (Android Chrome etc.). */
export function InstallButton({ className = "" }: { className?: string }) {
  const { locale } = useI18n();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const update = () => setReady(Boolean(deferred));
    update();
    listeners.add(update);
    return () => {
      listeners.delete(update);
    };
  }, []);
  if (!ready) return null;
  return (
    <button
      type="button"
      onClick={async () => {
        const e = deferred;
        if (!e) return;
        await e.prompt();
        await e.userChoice.catch(() => undefined);
        deferred = null;
        listeners.forEach((l) => l());
      }}
      className={className || "rounded-full bg-emerald-accent px-3 py-1.5 text-sm font-bold text-brand-950"}
    >
      {locale === "bn" ? "অ্যাপ ইনস্টল" : "Install app"}
    </button>
  );
}
