import { db } from "@workspace/db";
import { safelistEntriesTable } from "@workspace/db/schema";

let safelistCache: Set<string> = new Set();
let cacheExpiry = 0;
const CACHE_TTL_MS = 60_000;

export async function isSafelisted(value: string): Promise<boolean> {
  const now = Date.now();
  if (now > cacheExpiry) {
    const entries = await db.select().from(safelistEntriesTable);
    safelistCache = new Set(entries.map((e) => e.value.toLowerCase()));
    cacheExpiry = now + CACHE_TTL_MS;
  }
  return safelistCache.has(value.toLowerCase());
}

export function invalidateSafelistCache(): void {
  cacheExpiry = 0;
}
