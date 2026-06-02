import assert from "node:assert/strict";
import { createIdempotencyKey, normalizeQueryForIdempotency } from "../src/services/idempotency";

export function runIdempotencyTests() {
  assert.equal(
    normalizeQueryForIdempotency("  Solid   State\tFermentation \n Brewer's Spent Grain  "),
    "solid state fermentation brewer's spent grain"
  );

  const date = new Date("2026-06-02T10:30:00.000Z");
  const keyA = createIdempotencyKey(
    "Researcher@Example.com",
    "Solid State Fermentation Brewer's Spent Grain",
    date
  );
  const keyB = createIdempotencyKey(
    "researcher@example.com",
    "solid  state fermentation brewer's spent grain",
    date
  );
  const nextDayKey = createIdempotencyKey(
    "researcher@example.com",
    "solid  state fermentation brewer's spent grain",
    new Date("2026-06-03T00:01:00.000Z")
  );

  assert.equal(keyA, keyB);
  assert.notEqual(keyA, nextDayKey);
  assert.match(keyA, /^idem_20260602_/);
}
