/**
 * Browser API client. The access token lives only in memory (not localStorage) to limit
 * exposure to XSS; the refresh token is an httpOnly cookie the page JavaScript can't read.
 */
// Empty = same origin (the site proxies /api to the API service). Set NEXT_PUBLIC_API_URL only to call the API directly.
const API = process.env.NEXT_PUBLIC_API_URL ?? "";

let accessToken: string | null = null;

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

export function setAccessToken(t: string | null) {
  accessToken = t;
}

export function isLoggedIn() {
  return accessToken !== null;
}

async function refresh(): Promise<boolean> {
  const res = await fetch(`${API}/api/auth/refresh`, {
    method: "POST",
    credentials: "include",
    headers: { "x-requested-with": "sylhet-ride-web" },
  }).catch(() => null);
  if (!res?.ok) return false;
  const data = (await res.json()) as { accessToken: string };
  accessToken = data.accessToken;
  return true;
}

export async function api<T>(path: string, init: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const doFetch = () =>
    fetch(`${API}${path}`, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      credentials: "include",
      headers: {
        "content-type": "application/json",
        "x-requested-with": "sylhet-ride-web",
        ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });

  let res: Response;
  try {
    res = await doFetch();
    if (res.status === 401 && init.auth !== false && (await refresh())) res = await doFetch();
  } catch {
    throw new ApiError(0, "NETWORK", "No internet connection. Please check your network and try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = (data as { error?: { code: string; message: string; details?: unknown } }).error;
    throw new ApiError(res.status, err?.code ?? "ERROR", err?.message ?? "Something went wrong", err?.details);
  }
  return data as T;
}

/** Restores a session from the refresh cookie on page load. */
export async function restoreSession(): Promise<boolean> {
  return accessToken ? true : refresh();
}

// ── Response types ──

export interface FareLine {
  code: string;
  label: string;
  amountPoisha: number;
}

export type VehicleTypeCode = "CNG" | "MOTORCYCLE" | "NOAH" | "HIACE";

export type VehicleOption =
  | { vehicleType: VehicleTypeCode; available: true; estimateId: string; fare: { totalPoisha: number; lines: FareLine[] }; isDemoFare: boolean; requiresCustomerNid: boolean }
  | { vehicleType: VehicleTypeCode; available: false; reason: "OUTSIDE_COVERAGE" | "NOT_CONFIGURED" };

export interface Estimate {
  distanceMeters: number;
  durationSec: number;
  polyline: string | null;
  dropoffDistrict: { en: string; bn: string; division: string };
  isIntercity: boolean;
  options: VehicleOption[];
  expiresAt: string;
}

export interface CustomerMe {
  name: string | null;
  phone: string;
  phoneMasked: string;
  phoneVerified: boolean;
  nid: string | null;
  nidProvided: boolean;
}

export interface BookingView {
  id: string;
  code: string;
  status: string;
  vehicleType?: VehicleTypeCode;
  scheduledFor?: string | null;
  estimatedFarePoisha: number;
  driver: null | { name: string | null; vehicle: { registrationNumber: string } | null };
}

/** Fetches a protected file (e.g. a document image) and returns a local object URL for <img>/<iframe>. */
export async function apiBlobUrl(path: string): Promise<string> {
  const doFetch = () =>
    fetch(`${API}${path}`, {
      credentials: "include",
      headers: { "x-requested-with": "sylhet-ride-web", ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}) },
    });
  let res = await doFetch();
  if (res.status === 401 && (await refresh())) res = await doFetch();
  if (!res.ok) throw new ApiError(res.status, "FILE", "Could not open the file");
  return URL.createObjectURL(await res.blob());
}

export type Role = "CUSTOMER" | "DRIVER" | "ADMIN";
export interface SessionUser {
  id: string;
  phone: string;
  name: string | null;
  role: Role;
}

/** Remembers the role (not a secret) so the public navbar can link to the right dashboard. */
export function rememberRole(role: Role | null) {
  try {
    if (role) localStorage.setItem("sr_role", role);
    else localStorage.removeItem("sr_role");
  } catch {
    /* storage unavailable */
  }
}

export function rememberedRole(): Role | null {
  try {
    const r = localStorage.getItem("sr_role");
    return r === "CUSTOMER" || r === "DRIVER" || r === "ADMIN" ? r : null;
  } catch {
    return null;
  }
}

export function homeForRole(role: Role): string {
  return role === "DRIVER" ? "/driver" : role === "ADMIN" ? "/admin" : "/account";
}

export async function logout() {
  await api("/api/auth/logout", { method: "POST", auth: false }).catch(() => undefined);
  setAccessToken(null);
  rememberRole(null);
  window.location.href = "/";
}

export interface RideView {
  id: string;
  code: string;
  status: string;
  vehicleType: VehicleTypeCode;
  dropoffDistrict: string | null;
  scheduledFor: string | null;
  tripPurpose: string | null;
  customerNote: string | null;
  paymentMethod: "CASH" | "BKASH" | "SSLCOMMERZ";
  payment: { status: string; method: string; amountPoisha: number } | null;
  pickup: { lat: number; lng: number; address: string | null };
  dropoff: { lat: number; lng: number; address: string | null };
  estimatedFarePoisha: number;
  finalFarePoisha: number | null;
  createdAt: string;
  acceptedAt: string | null;
  arrivedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelledBy: string | null;
  cancelReason: string | null;
  requestExpiresAt: string;
  startPin: string | null;
  myRating: number | null;
  driver: null | {
    name: string | null;
    ratingAvg: string | number | null;
    ratingCount: number;
    phone: string | null;
    vehicle: { registrationNumber: string; colour: string | null; model: string | null; type: VehicleTypeCode } | null;
    location: { lat: number; lng: number; updatedAt: string } | null;
  };
}

export interface RideListItem {
  id: string;
  code: string;
  status: string;
  pickupAddress: string | null;
  dropoffAddress: string | null;
  estimatedFarePoisha: number;
  finalFarePoisha: number | null;
  paymentMethod: string;
  createdAt: string;
}

export interface DriverRideView {
  id: string;
  code: string;
  status: string;
  vehicleType: VehicleTypeCode;
  dropoffDistrict: string | null;
  scheduledFor: string | null;
  tripPurpose: string | null;
  customerNote: string | null;
  paymentMethod: string;
  pickup: { lat: number; lng: number; address: string | null };
  dropoff: { lat: number; lng: number; address: string | null };
  estimatedFarePoisha: number;
  finalFarePoisha: number | null;
  customer: { firstName: string; phone: string | null };
  payment: { status: string; amountPoisha: number } | null;
  pinRequired: boolean;
  navigationUrl: string;
}

/** Reads a File into base64 (no data: prefix). Photos are shrunk first so uploads work on slow mobile data. */
export async function fileToUpload(file: File): Promise<{ mimeType: string; dataBase64: string }> {
  let blob: Blob = file;
  let mimeType = file.type;
  if (file.type.startsWith("image/") && file.size > 600_000) {
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bmp.width * scale);
      canvas.height = Math.round(bmp.height * scale);
      canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      blob = await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("compress"))), "image/jpeg", 0.82));
      mimeType = "image/jpeg";
    } catch {
      /* keep the original */
    }
  }
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...Array.from(buf.subarray(i, i + 0x8000)));
  return { mimeType, dataBase64: btoa(bin) };
}
