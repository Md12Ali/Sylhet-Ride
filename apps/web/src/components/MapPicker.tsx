"use client";

import { useEffect, useRef } from "react";
import { Circle, CircleMarker, MapContainer, Marker, Polyline, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { SYLHET_CENTER } from "@/lib/places";

export interface MapPoint {
  lat: number;
  lng: number;
}

/** The phone's own GPS fix, shown as a blue dot like Uber / Bolt. */
export interface UserLocation extends MapPoint {
  accuracy: number;
}

function pin(color: string, letter: string) {
  return L.divIcon({
    className: "",
    iconSize: [32, 40],
    iconAnchor: [16, 38],
    html: `<svg width="32" height="40" viewBox="0 0 32 40"><path d="M16 39s13-12.4 13-23A13 13 0 0 0 3 16c0 10.6 13 23 13 23z" fill="${color}" stroke="#fff" stroke-width="2"/><text x="16" y="21" text-anchor="middle" font-size="13" font-weight="700" fill="#fff" font-family="sans-serif">${letter}</text></svg>`,
  });
}
const pickupIcon = pin("#065f3d", "A");
const dropIcon = pin("#1c2421", "B");
/** Driver's live position: a round badge with a small vehicle glyph. */
const driverIcon = L.divIcon({
  className: "",
  iconSize: [36, 36],
  iconAnchor: [18, 18],
  html: `<svg width="36" height="36" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="#10b981" stroke="#fff" stroke-width="3"/><path d="M10 21v-5.5c0-1.2.8-2.3 2-2.6l.8-.2h9.5c1.5 0 2.7 1.2 2.7 2.7V21z" fill="#fff"/><circle cx="13" cy="22" r="2.4" fill="#052e1c"/><circle cx="23" cy="22" r="2.4" fill="#052e1c"/></svg>`,
});

/** Decodes a Google/OSRM encoded polyline (precision 5). */
export function decodePolyline(str: string): [number, number][] {
  const out: [number, number][] = [];
  let i = 0, lat = 0, lng = 0;
  while (i < str.length) {
    for (const axis of [0, 1]) {
      let shift = 0, result = 0, b: number;
      do {
        b = str.charCodeAt(i++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (axis === 0) lat += d;
      else lng += d;
    }
    out.push([lat / 1e5, lng / 1e5]);
  }
  return out;
}

function ClickHandler({ onPick }: { onPick?: (p: MapPoint) => void }) {
  useMapEvents({ click: (e) => onPick?.({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

function FitBounds({ points, user }: { points: MapPoint[]; user: UserLocation | null }) {
  const map = useMap();
  // Only refit when the points actually move (not on every re-render).
  const key = points.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join("|");
  useEffect(() => {
    if (points.length === 1) map.setView([points[0]!.lat, points[0]!.lng], 16);
    else if (points.length > 1) map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), { padding: [40, 40] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key]);
  // No pickup yet but we know where the user is: centre on them once.
  const centred = useRef(false);
  useEffect(() => {
    if (user && points.length === 0 && !centred.current) {
      centred.current = true;
      map.setView([user.lat, user.lng], 16);
    }
  }, [map, user, points.length]);
  return null;
}

/** Round "go to my location" button in the map corner. */
function RecenterButton({ user, onLocate, label }: { user: UserLocation | null; onLocate?: () => void; label: string }) {
  const map = useMap();
  const boxRef = useRef<HTMLDivElement>(null);
  // Stop taps on the button from also counting as a map tap (which would move a pin).
  useEffect(() => {
    if (boxRef.current) L.DomEvent.disableClickPropagation(boxRef.current);
  }, []);
  return (
    <div ref={boxRef} className="leaflet-bottom leaflet-right">
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={() => {
          if (user) map.setView([user.lat, user.lng], 17);
          onLocate?.();
        }}
        className="leaflet-control mr-3 mb-3 grid size-11 place-items-center rounded-full bg-white text-brand-800 shadow-[var(--shadow-lift)] ring-1 ring-black/10"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <circle cx="12" cy="12" r="3.5" fill="currentColor" />
          <circle cx="12" cy="12" r="7.5" />
          <path d="M12 1.5v3m0 15v3M1.5 12h3m15 0h3" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

export default function MapPicker(props: {
  pickup: MapPoint | null;
  destination: MapPoint | null;
  polyline: string | null;
  onPick?: (p: MapPoint) => void;
  /** Called when the A or B pin is dragged to a new spot. */
  onDrag?: (field: "pickup" | "destination", p: MapPoint) => void;
  user?: UserLocation | null;
  /** Live driver position (ride tracking). */
  driver?: MapPoint | null;
  onLocate?: () => void;
  locateLabel?: string;
  className?: string;
}) {
  const points = [props.pickup, props.destination, props.driver ?? null].filter(Boolean) as MapPoint[];
  const user = props.user ?? null;
  const dragEnd = (field: "pickup" | "destination") => ({
    dragend: (e: L.LeafletEvent) => {
      const ll = (e.target as L.Marker).getLatLng();
      props.onDrag?.(field, { lat: ll.lat, lng: ll.lng });
    },
  });
  return (
    <MapContainer center={[SYLHET_CENTER.lat, SYLHET_CENTER.lng]} zoom={13} scrollWheelZoom={false} className={props.className ?? "h-72 w-full"}>
      <TileLayer
        url={process.env.NEXT_PUBLIC_MAP_TILE_URL ?? "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"}
        attribution={process.env.NEXT_PUBLIC_MAP_ATTRIBUTION ?? "&copy; OpenStreetMap contributors"}
      />
      <ClickHandler onPick={props.onPick} />
      <FitBounds points={points} user={user} />
      {user && (
        <>
          {user.accuracy < 2000 && <Circle center={[user.lat, user.lng]} radius={user.accuracy} pathOptions={{ color: "#2563eb", weight: 1, fillColor: "#3b82f6", fillOpacity: 0.12 }} />}
          <CircleMarker center={[user.lat, user.lng]} radius={8} pathOptions={{ color: "#ffffff", weight: 3, fillColor: "#2563eb", fillOpacity: 1 }} />
        </>
      )}
      {props.pickup && <Marker position={[props.pickup.lat, props.pickup.lng]} icon={pickupIcon} draggable={Boolean(props.onDrag)} eventHandlers={dragEnd("pickup")} zIndexOffset={1000} />}
      {props.destination && <Marker position={[props.destination.lat, props.destination.lng]} icon={dropIcon} draggable={Boolean(props.onDrag)} eventHandlers={dragEnd("destination")} />}
      {props.driver && <Marker position={[props.driver.lat, props.driver.lng]} icon={driverIcon} zIndexOffset={2000} />}
      <RecenterButton user={user} onLocate={props.onLocate} label={props.locateLabel ?? "My location"} />
      {props.polyline && <Polyline positions={decodePolyline(props.polyline)} pathOptions={{ color: "#059660", weight: 5, opacity: 0.85 }} />}
    </MapContainer>
  );
}
