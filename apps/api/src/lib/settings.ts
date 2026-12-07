import { prisma } from "./prisma.js";

/** Admin-editable platform settings with code fallbacks. Cached briefly to avoid a query per request. */
const cache = new Map<string, { value: unknown; at: number }>();
const TTL_MS = 15_000;

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value as T;
  const row = await prisma.systemSetting.findUnique({ where: { key } });
  const value = (row?.value ?? fallback) as T;
  cache.set(key, { value, at: Date.now() });
  return value;
}

export function invalidateSetting(key: string) {
  cache.delete(key);
}
