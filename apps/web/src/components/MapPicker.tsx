"use client";

import { useEffect } from "react";
import { MapContainer, Marker, Polyline, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { SYLHET_CENTER } from "@/lib/places";

export interface MapPoint {
  lat: number;
  lng: number;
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

function FitBounds({ points }: { points: MapPoint[] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 1) map.setView([points[0]!.lat, points[0]!.lng], 15);
    if (points.length > 1) map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), { padding: [40, 40] });
  }, [map, points]);
  return null;
}

export default function MapPicker(props: {
  pickup: MapPoint | null;
  destination: MapPoint | null;
  polyline: string | null;
  onPick?: (p: MapPoint) => void;
  className?: string;
}) {
  const points = [props.pickup, props.destination].filter(Boolean) as MapPoint[];
  return (
    <MapContainer center={[SYLHET_CENTER.lat, SYLHET_CENTER.lng]} zoom={13} scrollWheelZoom={false} className={props.className ?? "h-72 w-full"}>
      <TileLayer
        url={process.env.NEXT_PUBLIC_MAP_TILE_URL ?? "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"}
        attribution={process.env.NEXT_PUBLIC_MAP_ATTRIBUTION ?? "&copy; OpenStreetMap contributors"}
      />
      <ClickHandler onPick={props.onPick} />
      <FitBounds points={points} />
      {props.pickup && <Marker position={[props.pickup.lat, props.pickup.lng]} icon={pickupIcon} />}
      {props.destination && <Marker position={[props.destination.lat, props.destination.lng]} icon={dropIcon} />}
      {props.polyline && <Polyline positions={decodePolyline(props.polyline)} pathOptions={{ color: "#059660", weight: 5, opacity: 0.85 }} />}
    </MapContainer>
  );
}
