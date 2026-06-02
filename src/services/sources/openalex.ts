import { normalizeDoi } from "../paperRecords";
import type { NormalizedPaperRecord, SourceSearchResult } from "./types";

type OpenAlexAuthor = {
  author?: {
    display_name?: string;
  };
};

export type OpenAlexWork = {
  id?: string;
  doi?: string | null;
  display_name?: string | null;
  title?: string | null;
  publication_year?: number | null;
  authorships?: OpenAlexAuthor[];
  abstract_inverted_index?: Record<string, number[]> | null;
  open_access?: {
    is_oa?: boolean | null;
    oa_status?: string | null;
    oa_url?: string | null;
  } | null;
  primary_location?: {
    landing_page_url?: string | null;
  } | null;
};

type OpenAlexResponse = {
  meta?: {
    count?: number;
  };
  results?: OpenAlexWork[];
};

export type SearchOpenAlexPapersParams = {
  query: string;
  expandedQueries: string[];
  limit: number;
  mailto?: string;
};

const OPENALEX_WORKS_URL = "https://api.openalex.org/works";
const REQUEST_TIMEOUT_MS = 12_000;

export function reconstructOpenAlexAbstract(
  abstractInvertedIndex: Record<string, number[]> | null | undefined
): string | null {
  if (!abstractInvertedIndex) {
    return null;
  }

  const positionedWords: Array<[number, string]> = [];

  for (const [word, positions] of Object.entries(abstractInvertedIndex)) {
    for (const position of positions) {
      if (Number.isInteger(position) && position >= 0) {
        positionedWords.push([position, word]);
      }
    }
  }

  if (positionedWords.length === 0) {
    return null;
  }

  positionedWords.sort(([left], [right]) => left - right);
  return positionedWords.map(([, word]) => word).join(" ");
}

function doiUrl(doi: string | null): string | null {
  return doi ? `https://doi.org/${doi}` : null;
}

function authorList(authorships: OpenAlexAuthor[] | undefined): string {
  return Array.from(
    new Set(
      (authorships ?? [])
        .map((authorship) => authorship.author?.display_name?.trim())
        .filter((author): author is string => Boolean(author))
    )
  ).join("; ");
}

export function normalizeOpenAlexWork(work: OpenAlexWork): NormalizedPaperRecord | null {
  const title = (work.display_name ?? work.title ?? "").trim();
  const sourceUrl = work.primary_location?.landing_page_url?.trim() || work.id?.trim() || "";

  if (!title || !sourceUrl) {
    return null;
  }

  const doi = normalizeDoi(work.doi);
  const isOa = typeof work.open_access?.is_oa === "boolean" ? work.open_access.is_oa : null;
  const oaStatus = work.open_access?.oa_status?.trim() || null;

  return {
    document_type: "paper",
    title,
    identifier: doi ?? work.id ?? null,
    doi,
    openalex_id: work.id ?? null,
    authors_or_inventors: authorList(work.authorships),
    assignee: null,
    year: typeof work.publication_year === "number" ? work.publication_year : null,
    source: "openalex",
    source_url: sourceUrl,
    doi_url: doiUrl(doi),
    abstract: reconstructOpenAlexAbstract(work.abstract_inverted_index),
    oa_status: oaStatus,
    is_oa: isOa,
    pdf_url: null,
    download_status: "metadata_only",
    rights_status: isOa ? "open_access_metadata" : "closed_or_unknown_metadata",
    requires_user_authentication: isOa === true ? false : true,
    notebooklm_ready: false,
    simulated: false,
    error: null
  };
}

function uniqueQueries(query: string, expandedQueries: string[]): string[] {
  return Array.from(
    new Set(
      [query, ...expandedQueries]
        .map((value) => value.trim().replace(/\s+/g, " "))
        .filter(Boolean)
    )
  );
}

async function fetchOpenAlexQuery(
  query: string,
  perQueryLimit: number,
  mailto: string | undefined
): Promise<OpenAlexResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const url = new URL(OPENALEX_WORKS_URL);
    url.searchParams.set("search", query);
    url.searchParams.set("per-page", perQueryLimit.toString());
    url.searchParams.set("sort", "relevance_score:desc");

    if (mailto) {
      url.searchParams.set("mailto", mailto);
    }

    const response = await fetch(url, {
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error(`OpenAlex returned HTTP ${response.status} for query "${query}".`);
    }

    return (await response.json()) as OpenAlexResponse;
  } finally {
    clearTimeout(timeout);
  }
}

export async function searchOpenAlexPapers(
  params: SearchOpenAlexPapersParams
): Promise<SourceSearchResult> {
  const enabled = process.env.ENABLE_LIVE_SEARCH?.trim().toLowerCase() === "true";

  if (!enabled) {
    return {
      source: "openalex",
      status: "DISABLED",
      records: [],
      errors: [],
      warnings: ["OpenAlex live paper metadata search is disabled."],
      rawCount: 0
    };
  }

  const queries = uniqueQueries(params.query, params.expandedQueries);
  const warnings: string[] = [];
  const errors: string[] = [];
  const records: NormalizedPaperRecord[] = [];
  let rawCount = 0;

  if (!params.mailto) {
    warnings.push("OPENALEX_MAILTO is not set. OpenAlex search will run without polite-pool contact metadata.");
  }

  const perQueryLimit = Math.max(1, Math.ceil(params.limit / Math.max(queries.length, 1)));

  for (const query of queries) {
    if (records.length >= params.limit) {
      break;
    }

    try {
      const response = await fetchOpenAlexQuery(query, perQueryLimit, params.mailto);
      const works = response.results ?? [];
      rawCount += works.length;

      for (const work of works) {
        const normalized = normalizeOpenAlexWork(work);
        if (normalized) {
          records.push(normalized);
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : `OpenAlex query failed for "${query}".`;
      errors.push(message);
    }
  }

  const status = errors.length > 0 && records.length > 0
    ? "PARTIAL"
    : errors.length > 0
      ? "FAILED"
      : "SUCCESS";

  return {
    source: "openalex",
    status,
    records: records.slice(0, params.limit),
    errors,
    warnings,
    rawCount
  };
}
