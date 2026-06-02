import assert from "node:assert/strict";
import { createQuerySlug, expandQuery } from "../src/services/queryExpansion";

export function runQueryExpansionTests() {
  assert.equal(
    createQuerySlug("solid state fermentation brewer's spent grain"),
    "solid_state_fermentation_brewers_spent_grain"
  );

  const expanded = expandQuery("solid state fermentation brewer's spent grain");

  assert.equal(expanded[0], "solid state fermentation brewer's spent grain");
  assert.ok(expanded.includes("brewer's spent grain"));
  assert.ok(expanded.includes("BSG"));
  assert.ok(expanded.includes("solid state fermentation"));
  assert.ok(expanded.includes("solid-state fermentation"));
  assert.ok(expanded.includes("filamentous fungi fermentation"));
}
