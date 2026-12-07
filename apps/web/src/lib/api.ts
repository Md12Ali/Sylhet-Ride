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
