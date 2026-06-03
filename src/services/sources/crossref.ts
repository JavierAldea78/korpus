import { normalizeDoi } from "../paperRecords";
import type { NormalizedPaperRecord, SourceSearchResult } from "./types";

export type SearchCrossrefPapersParams = {
  query: string;
  limit: number;
  mailto?: string;
  enabled: boolean;
};

const CROSSREF_API_URL = "https://api.crossref.org/works";
const REQUEST_TIMEOUT_MS = 12_000;

function authorList(authors: any[] | undefined): string {
  return (authors ?? [])
    .map((a) => `${a.given ?? ""} ${a.family ?? ""}`.trim())
    .filter(Boolean)
    .join("; ");
}

export async function searchCrossrefPapers(params: SearchCrossrefPapersParams): Promise<SourceSearchResult> {
  if (!params.enabled) {
    return {
      source: "crossref",
      status: "DISABLED",
      records: [],
      errors: [],
      warnings: [],
      rawCount: 0
    };
  }

  try {
    const url = new URL(CROSSREF_API_URL);
    url.searchParams.set("query", params.query);
    url.searchParams.set("rows", Math.min(params.limit, 50).toString());
    url.searchParams.set("sort", "relevance");
    url.searchParams.set("order", "desc");
    
    if (params.mailto) {
      url.searchParams.set("mailto", params.mailto);
    }

    const response = await fetch(url, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });

    if (!response.ok) {
      throw new Error(`Crossref returned HTTP ${response.status}`);
    }

    const data = await response.json();
    const items = data.message?.items ?? [];
    const records: NormalizedPaperRecord[] = items.map((item: any) => {
      const doi = normalizeDoi(item.DOI);
      const title = (item.title?.[0] ?? "Untitled").trim();
      
      return {
        document_type: "paper",
        title,
        identifier: doi ?? item.URL ?? null,
        doi,
        authors_or_inventors: authorList(item.author),
        year: item.issued?.["date-parts"]?.[0]?.[0] ?? null,
        source: "crossref",
        source_url: item.URL ?? (doi ? `https://doi.org/${doi}` : ""),
        doi_url: doi ? `https://doi.org/${doi}` : null,
        abstract: item.abstract ?? null,
        venue: item["container-title"]?.[0] ?? null,
        download_status: "metadata_only",
        rights_status: "closed_or_unknown_metadata",
        requires_user_authentication: true,
        notebooklm_ready: false,
        simulated: false,
        error: null
      };
    }).filter((r: any) => r.title !== "Untitled");

    return {
      source: "crossref",
      status: "SUCCESS",
      records,
      errors: [],
      warnings: [],
      rawCount: data.message?.["total-results"] ?? records.length
    };
  } catch (error) {
    return {
      source: "crossref",
      status: "FAILED",
      records: [],
      errors: [error instanceof Error ? error.message : String(error)],
      warnings: [],
      rawCount: 0
    };
  }
}
