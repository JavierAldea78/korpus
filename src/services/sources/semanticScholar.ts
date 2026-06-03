import { normalizeDoi } from "../paperRecords";
import type { NormalizedPaperRecord, SourceSearchResult } from "./types";

type SemanticScholarAuthor = {
  name?: string | null;
};

export type SemanticScholarPaper = {
  paperId?: string | null;
  externalIds?: {
    DOI?: string | null;
  } | null;
  title?: string | null;
  abstract?: string | null;
  year?: number | null;
  authors?: SemanticScholarAuthor[];
  venue?: string | null;
  publicationDate?: string | null;
  url?: string | null;
  openAccessPdf?: {
    url?: string | null;
    status?: string | null;
  } | null;
  fieldsOfStudy?: string[] | null;
  citationCount?: number | null;
  influentialCitationCount?: number | null;
};

type SemanticScholarSearchResponse = {
  total?: number;
  data?: SemanticScholarPaper[];
};

export type SemanticScholarSourceResult = SourceSearchResult & {
  source: "semantic_scholar";
};

export type SemanticScholarEnrichmentResult = {
  source: "semantic_scholar";
  status: SourceSearchResult["status"];
  recordsFound: number;
  recordsMerged: number;
  warnings: string[];
  errors: string[];
};

export type SearchSemanticScholarPapersParams = {
  query: string;
  expandedQueries: string[];
  limit: number;
  apiKey?: string;
  enabled: boolean;
};

export type EnrichPapersWithSemanticScholarParams = {
  papers: NormalizedPaperRecord[];
  apiKey?: string;
  enabled: boolean;
};

const SEMANTIC_SCHOLAR_SEARCH_URL = "https://api.semanticscholar.org/graph/v1/paper/search";
const REQUEST_TIMEOUT_MS = 12_000;
export const SEMANTIC_SCHOLAR_RATE_LIMIT_POLICY = "1 request every 1200ms, no parallel requests";
export const SEMANTIC_SCHOLAR_FIELDS = [
  "paperId",
  "externalIds",
  "title",
  "abstract",
  "year",
  "authors",
  "venue",
  "publicationDate",
  "url",
  "openAccessPdf",
  "fieldsOfStudy",
  "citationCount",
  "influentialCitationCount"
].join(",");

export class SemanticScholarRequestScheduler {
  private queue: Promise<unknown> = Promise.resolve();
  private lastRequestStartedAt = 0;

  constructor(private readonly intervalMs = 1200) {}

  schedule<T>(task: () => Promise<T>): Promise<T> {
    const run = async () => {
      const elapsed = Date.now() - this.lastRequestStartedAt;
      const waitMs = Math.max(0, this.intervalMs - elapsed);
      if (waitMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }

      this.lastRequestStartedAt = Date.now();
      return task();
    };

    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }
}

const semanticScholarScheduler = new SemanticScholarRequestScheduler();

function cleanText(value: string | null | undefined): string {
  return (value ?? "").trim().replace(/\s+/g, " ");
}

function authorList(authors: SemanticScholarAuthor[] | undefined): string {
  return Array.from(
    new Set(
      (authors ?? [])
        .map((author) => cleanText(author.name))
        .filter(Boolean)
    )
  ).join("; ");
}

function doiUrl(doi: string | null): string | null {
  return doi ? `https://doi.org/${doi}` : null;
}

function uniqueQueries(query: string, expandedQueries: string[]): string[] {
  return Array.from(
    new Set(
      [query, ...expandedQueries]
        .map((value) => value.trim().replace(/\s+/g, " "))
        .filter(Boolean)
    )
  ).slice(0, 8);
}

export function normalizeSemanticScholarPaper(
  paper: SemanticScholarPaper
): NormalizedPaperRecord | null {
  const title = cleanText(paper.title);
  const paperId = cleanText(paper.paperId) || null;
  const sourceUrl = cleanText(paper.url) || (paperId ? `https://www.semanticscholar.org/paper/${paperId}` : "");

  if (!title || !sourceUrl) {
    return null;
  }

  const doi = normalizeDoi(paper.externalIds?.DOI);

  return {
    document_type: "paper",
    title,
    identifier: doi ?? paperId,
    doi,
    openalex_id: null,
    semantic_scholar_id: paperId,
    authors_or_inventors: authorList(paper.authors),
    assignee: null,
    year: typeof paper.year === "number" ? paper.year : null,
    source: "semantic_scholar",
    source_url: sourceUrl,
    doi_url: doiUrl(doi),
    abstract: cleanText(paper.abstract) || null,
    semantic_scholar_url: sourceUrl,
    citation_count: typeof paper.citationCount === "number" ? paper.citationCount : null,
    influential_citation_count:
      typeof paper.influentialCitationCount === "number" ? paper.influentialCitationCount : null,
    venue: cleanText(paper.venue) || null,
    fields_of_study: Array.isArray(paper.fieldsOfStudy) ? paper.fieldsOfStudy.filter(Boolean).join("; ") : null,
    oa_status: paper.openAccessPdf?.url ? "open_access_pdf_metadata_present" : null,
    is_oa: null,
    pdf_url: null,
    download_status: "metadata_only",
    rights_status: "metadata_only",
    requires_user_authentication: false,
    notebooklm_ready: false,
    simulated: false,
    error: null
  };
}

async function fetchSemanticScholarQuery(params: {
  query: string;
  limit: number;
  apiKey?: string;
}): Promise<SemanticScholarSearchResponse> {
  return semanticScholarScheduler.schedule(async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const url = new URL(SEMANTIC_SCHOLAR_SEARCH_URL);
      url.searchParams.set("query", params.query);
      url.searchParams.set("limit", Math.min(Math.max(params.limit, 1), 50).toString());
      url.searchParams.set("fields", SEMANTIC_SCHOLAR_FIELDS);

      const headers: Record<string, string> = {};
      if (params.apiKey) {
        headers["x-api-key"] = params.apiKey;
      }

      const response = await fetch(url, {
        headers,
        signal: controller.signal
      });

      if (response.status === 429) {
        throw new Error("Semantic Scholar returned HTTP 429 rate limit. No aggressive retry attempted.");
      }

      if (!response.ok) {
        throw new Error(`Semantic Scholar returned HTTP ${response.status}: ${response.statusText}.`);
      }

      return (await response.json()) as SemanticScholarSearchResponse;
    } finally {
      clearTimeout(timeout);
    }
  });
}

export async function searchSemanticScholarPapers(
  params: SearchSemanticScholarPapersParams
): Promise<SemanticScholarSourceResult> {
  if (!params.enabled) {
    return {
      source: "semantic_scholar",
      status: "DISABLED",
      records: [],
      errors: [],
      warnings: [],
      rawCount: 0
    };
  }

  const queries = uniqueQueries(params.query, params.expandedQueries);
  const records: NormalizedPaperRecord[] = [];
  const warnings: string[] = [];
  const errors: string[] = [];

  if (!params.apiKey) {
    warnings.push(
      "SEMANTIC_SCHOLAR_API_KEY is not set. Semantic Scholar search will run with standard rate limits."
    );
  }
  let rawCount = 0;
  const perQueryLimit = Math.max(1, Math.ceil(params.limit / Math.max(queries.length, 1)));

  for (const query of queries) {
    if (records.length >= params.limit) {
      break;
    }

    try {
      const response = await fetchSemanticScholarQuery({
        query,
        limit: perQueryLimit,
        apiKey: params.apiKey
      });
      const papers = response.data ?? [];
      rawCount += papers.length;

      for (const paper of papers) {
        const normalized = normalizeSemanticScholarPaper(paper);
        if (normalized) {
          records.push(normalized);
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : `Semantic Scholar query failed for "${query}".`;
      errors.push(message);
      if (message.includes("429")) {
        break;
      }
    }
  }

  return {
    source: "semantic_scholar",
    status: errors.length > 0 && records.length > 0 ? "PARTIAL" : errors.length > 0 ? "FAILED" : "SUCCESS",
    records: records.slice(0, params.limit),
    warnings,
    errors,
    rawCount
  };
}

export function mergeSemanticScholarRecord(
  target: NormalizedPaperRecord,
  enrichment: NormalizedPaperRecord
): NormalizedPaperRecord {
  return {
    ...target,
    semantic_scholar_id: target.semantic_scholar_id ?? enrichment.semantic_scholar_id ?? null,
    semantic_scholar_url: target.semantic_scholar_url ?? enrichment.semantic_scholar_url ?? null,
    citation_count: target.citation_count ?? enrichment.citation_count ?? null,
    influential_citation_count:
      target.influential_citation_count ?? enrichment.influential_citation_count ?? null,
    venue: target.venue ?? enrichment.venue ?? null,
    fields_of_study: target.fields_of_study ?? enrichment.fields_of_study ?? null,
    abstract: target.abstract ?? enrichment.abstract,
    doi: target.doi ?? enrichment.doi,
    doi_url: target.doi_url ?? enrichment.doi_url,
    identifier: target.identifier ?? enrichment.identifier
  };
}

export async function enrichPapersWithSemanticScholar(
  params: EnrichPapersWithSemanticScholarParams
): Promise<SemanticScholarEnrichmentResult> {
  if (!params.enabled) {
    return {
      source: "semantic_scholar",
      status: "DISABLED",
      recordsFound: 0,
      recordsMerged: 0,
      warnings: [],
      errors: []
    };
  }

  const papersToEnrich = params.papers.filter((p) => !!p.doi);
  if (papersToEnrich.length === 0) {
    return {
      source: "semantic_scholar",
      status: "SUCCESS",
      recordsFound: 0,
      recordsMerged: 0,
      warnings: ["No papers with DOIs found for enrichment."],
      errors: []
    };
  }

  const result: SemanticScholarEnrichmentResult = {
    source: "semantic_scholar",
    status: "SUCCESS",
    recordsFound: 0,
    recordsMerged: 0,
    warnings: [],
    errors: []
  };

  if (!params.apiKey) {
    result.warnings.push(
      "SEMANTIC_SCHOLAR_API_KEY is not set. Enrichment will run with standard rate limits."
    );
  }

  // Use the batch endpoint if possible, but for simplicity and safety with rate limits, 
  // we'll do them in sequence using the scheduler we already have.
  // In a real production app, /paper/batch would be better.
  
  for (const paper of papersToEnrich) {
    try {
      const doi = paper.doi!;
      const encodedDoi = encodeURIComponent(`DOI:${doi}`);
      const url = `https://api.semanticscholar.org/graph/v1/paper/${encodedDoi}?fields=${SEMANTIC_SCHOLAR_FIELDS}`;

      const enrichmentData = await semanticScholarScheduler.schedule(async () => {
        const headers: Record<string, string> = {};
        if (params.apiKey) {
          headers["x-api-key"] = params.apiKey;
        }
        const resp = await fetch(url, { headers });
        if (resp.status === 404) return null;
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        return (await resp.json()) as SemanticScholarPaper;
      });

      if (enrichmentData) {
        const normalized = normalizeSemanticScholarPaper(enrichmentData);
        if (normalized) {
          result.recordsFound++;
          const merged = mergeSemanticScholarRecord(paper, normalized);
          Object.assign(paper, merged);
          result.recordsMerged++;
        }
      }
    } catch (error) {
      result.errors.push(`Enrichment failed for DOI ${paper.doi}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  if (result.errors.length > 0) {
    result.status = result.recordsMerged > 0 ? "PARTIAL" : "FAILED";
  }

  return result;
}
