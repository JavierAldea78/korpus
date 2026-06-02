import type { SourceSearchResult } from "./types";

export async function searchCrossrefPapers(): Promise<SourceSearchResult> {
  return {
    source: "crossref",
    status: "DISABLED",
    records: [],
    errors: [],
    warnings: [],
    rawCount: 0
  };
}
