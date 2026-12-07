import { HomePage } from "@/components/HomePage";

const API = process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/** Reads demo mode from the API; if the API is unreachable, the site stays in demo mode (safe default). */
async function getDemoMode(): Promise<boolean> {
  try {
    const res = await fetch(`${API}/api/public/config`, { next: { revalidate: 60 } });
    if (!res.ok) return true;
    const data = (await res.json()) as { demoMode?: boolean };
    return data.demoMode !== false;
  } catch {
    return true;
  }
}

export default async function Page() {
  return <HomePage demoMode={await getDemoMode()} />;
}
