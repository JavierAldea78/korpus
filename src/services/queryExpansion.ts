const SLUG_MAX_LENGTH = 96;

export function createQuerySlug(query: string): string {
  const slug = query
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['`]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_+/g, "_")
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/_+$/g, "");

  return slug || "untitled_query";
}

export function expandQuery(query: string): string[] {
  const trimmed = query.trim().replace(/\s+/g, " ");
  const lower = trimmed.toLowerCase();
  const expanded = [trimmed];

  if (lower.includes("brewer")) {
    expanded.push("brewer's spent grain", "BSG", "spent barley grain", "beer bagasse");
  }

  if (lower.includes("solid state fermentation") || lower.includes("solid-state fermentation")) {
    expanded.push(
      "solid state fermentation",
      "SSF",
      "solid-state fermentation",
      "fungal fermentation",
      "filamentous fungi fermentation"
    );
  }

  return Array.from(new Set(expanded));
}
