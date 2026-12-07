import type { VehicleTypeCode } from "@/lib/api";

/** Simple side-view icons, original artwork. Inherit colour from currentColor. */
export function VehicleIcon({ type, size = 40 }: { type: VehicleTypeCode; size?: number }) {
  const common = { width: size, height: size * 0.6, viewBox: "0 0 60 36", fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinejoin: "round" as const, strokeLinecap: "round" as const, "aria-hidden": true };
  switch (type) {
    case "CNG":
      return (
        <svg {...common}>
          <path d="M10 27V15c0-3 2-6 5-7l3-1h20c4 0 7 3 7 7v13z" fill="currentColor" fillOpacity=".12" />
          <path d="M14 18v-3c0-2 1-3 3-4h7v7zM29 11h10v7H29z" />
          <path d="M10 22h35" strokeWidth="3" />
          <circle cx="16" cy="28" r="4" fill="white" /><circle cx="40" cy="28" r="4" fill="white" />
        </svg>
      );
    case "MOTORCYCLE":
      return (
        <svg {...common}>
          <circle cx="13" cy="26" r="6" fill="white" /><circle cx="47" cy="26" r="6" fill="white" />
          <path d="M13 26l9-10h12l6 10M22 16l-3-5h-5M34 16l4-6h6M30 16v-4h-6" />
          <path d="M24 16h12l-4 6h-6z" fill="currentColor" fillOpacity=".15" />
        </svg>
      );
    case "NOAH":
      return (
        <svg {...common}>
          <path d="M5 26v-8l8-10h30c4 0 7 3 9 8l2 4v6z" fill="currentColor" fillOpacity=".12" />
          <path d="M15 10h12v8H9zM30 10h12l4 8H30z" />
          <circle cx="16" cy="27" r="4.5" fill="white" /><circle cx="44" cy="27" r="4.5" fill="white" />
        </svg>
      );
    case "HIACE":
      return (
        <svg {...common}>
          <path d="M3 27V9c0-2 1-3 3-3h38c4 0 7 2 9 6l4 8v7z" fill="currentColor" fillOpacity=".12" />
          <path d="M8 10h9v7H8zM20 10h9v7h-9zM32 10h10l5 7H32z" />
          <circle cx="14" cy="28" r="4.5" fill="white" /><circle cx="46" cy="28" r="4.5" fill="white" />
        </svg>
      );
  }
}
