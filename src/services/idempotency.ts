import { createHash } from "node:crypto";
import { createQuerySlug } from "./queryExpansion";

export function normalizeQueryForIdempotency(query: string): string {
  return query
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ");
}

export function getUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function createIdempotencyKey(userEmail: string, query: string, date: Date): string {
  const normalizedEmail = userEmail.trim().toLowerCase();
  const normalizedQuery = normalizeQueryForIdempotency(query);
  const dateKey = getUtcDateKey(date);
  const hash = createHash("sha256")
    .update(`${normalizedEmail}\n${normalizedQuery}\n${dateKey}`)
    .digest("hex")
    .slice(0, 24);

  return `idem_${dateKey.replace(/-/g, "")}_${createQuerySlug(normalizedQuery)}_${hash}`;
}
