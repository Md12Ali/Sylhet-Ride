"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useApp } from "@/i18n/app-dictionary";
import { api } from "@/lib/api";
import { AppShell, Badge, Card, Spinner, statusTone } from "@/components/AppShell";

const MapPicker = dynamic(() => import("@/components/MapPicker"), { ssr: false, loading: () => <div className="h-80 w-full animate-pulse bg-mint/60" /> });

interface Shared {
  code: string;
  status: string;
  driverFirstName: string | null;
  vehicle: string | null;
  dropoffAddress: string | null;
  location: { lat: number; lng: number; updatedAt: string } | null;
}

/** Public live-trip page for the family/friends a passenger shared their ride with. */
export default function SharePage() {
  const { token } = useParams<{ token: string }>();
  const { a, t, locale } = useApp();
  const [trip, setTrip] = useState<Shared | null>(null);
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () =>
      api<Shared>(`/api/public/share/${token}`, { auth: false })
        .then((r) => alive && setTrip(r))
        .catch(() => alive && setEnded(true));
    load();
    const h = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(h);
    };
  }, [token]);

  return (
    <AppShell user={null}>
      {ended ? (
        <Card>
          <h1 className="text-lg font-bold">{locale === "bn" ? "এই ট্রিপ শেষ হয়েছে বা লিংকটি আর সক্রিয় নেই।" : "This trip has ended or the link is no longer active."}</h1>
        </Card>
      ) : !trip ? (
        <Spinner label={a.common.loading} />
      ) : (
        <div className="space-y-4">
          <Card>
            <div className="flex items-center justify-between gap-3">
              <h1 className="text-lg font-extrabold">
                {locale === "bn" ? "লাইভ ট্রিপ" : "Live trip"} · {trip.code}
              </h1>
              <Badge tone={statusTone(trip.status)}>{t.status[trip.status] ?? trip.status}</Badge>
            </div>
            <p className="mt-2 text-sm text-ink">
              {trip.driverFirstName ?? "—"} · <span className="font-mono font-bold">{trip.vehicle ?? "—"}</span>
            </p>
            {trip.dropoffAddress && (
              <p className="mt-1 text-sm text-muted">
                {a.ride.to}: {trip.dropoffAddress}
              </p>
            )}
          </Card>
          <Card className="!p-0 overflow-hidden">
            <MapPicker pickup={null} destination={null} driver={trip.location} polyline={null} className="h-80 w-full sm:h-[28rem]" />
          </Card>
          <p className="text-center text-sm text-muted">
            {locale === "bn" ? "বিপদ মনে হলে ৯৯৯-এ কল করুন।" : "If you think they are in danger, call 999."}{" "}
            <a href="tel:999" className="font-bold text-red-700">999</a>
          </p>
        </div>
      )}
    </AppShell>
  );
}
