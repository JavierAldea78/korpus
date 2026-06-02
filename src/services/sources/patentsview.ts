import type { NormalizedPatentRecord, PatentSourceResult } from "./types";

type PatentsViewInventor = {
  inventor_name_first?: string | null;
  inventor_name_last?: string | null;
  name_first?: string | null;
  name_last?: string | null;
};

type PatentsViewAssignee = {
  assignee_organization?: string | null;
  organization?: string | null;
  assignee_first_name?: string | null;
  assignee_last_name?: string | null;
};

type PatentsViewCpc = {
  cpc_group_id?: string | null;
  cpc_subgroup_id?: string | null;
  cpc_subsection_id?: string | null;
  cpc_class?: string | null;
};

export type PatentsViewPatent = {
  patent_id?: string | null;
  patent_number?: string | null;
  patent_title?: string | null;
  patent_date?: string | null;
  patent_year?: number | string | null;
  patent_abstract?: string | null;
  inventors?: PatentsViewInventor[];
  assignees?: PatentsViewAssignee[];
  cpc_current?: PatentsViewCpc[];
  cpcs?: PatentsViewCpc[];
  claims?: Array<{ claim_text?: string | null }>;
};

type PatentsViewResponse = {
  patents?: PatentsViewPatent[];
  count?: number;
  total_patent_count?: number;
  total_hits?: number;
};

export type SearchPatentMetadataParams = {
  query: string;
  expandedQueries: string[];
  limit: number;
  enabled: boolean;
};

const PATENTSVIEW_PATENT_SEARCH_URL = "https://search.patentsview.org/api/v1/patent/";
const PATENTSVIEW_PATENT_RECORD_URL = "https://search.patentsview.org/api/v1/patent";
const REQUEST_TIMEOUT_MS = 12_000;

function cleanText(value: string | null | undefined): string {
  return (value ?? "").trim().replace(/\s+/g, " ");
}

function uniqueValues(values: Array<string | null | undefined>): string[] {
  return Array.from(new Set(values.map(cleanText).filter(Boolean)));
}

function uniqueQueries(query: string, expandedQueries: string[]): string[] {
  return uniqueValues([query, ...expandedQueries]);
}

function asArray<T>(value: T[] | undefined): T[] {
  return Array.isArray(value) ? value : [];
}

function parseYear(value: number | string | null | undefined, publicationDate: string | null): number | null {
  if (typeof value === "number" && Number.isInteger(value)) {
    return value;
  }

  if (typeof value === "string" && /^\d{4}$/.test(value.trim())) {
    return Number(value.trim());
  }

  if (publicationDate && /^\d{4}/.test(publicationDate)) {
    return Number(publicationDate.slice(0, 4));
  }

  return null;
}

function inventorName(inventor: PatentsViewInventor): string {
  return cleanText(
    [inventor.inventor_name_first ?? inventor.name_first, inventor.inventor_name_last ?? inventor.name_last]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(" ")
  );
}

function assigneeName(assignee: PatentsViewAssignee): string {
  const organization = cleanText(assignee.assignee_organization ?? assignee.organization);
  if (organization) {
    return organization;
  }

  return cleanText(
    [assignee.assignee_first_name, assignee.assignee_last_name]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(" ")
  );
}

function cpcCode(cpc: PatentsViewCpc): string {
  return cleanText(cpc.cpc_subgroup_id ?? cpc.cpc_group_id ?? cpc.cpc_subsection_id ?? cpc.cpc_class);
}

function excerpt(value: string | null | undefined, maxLength = 900): string | null {
  const text = cleanText(value);
  if (!text) {
    return null;
  }

  return text.length > maxLength ? `${text.slice(0, maxLength).trimEnd()}...` : text;
}

export function normalizePatentsViewPatent(
  patent: PatentsViewPatent,
  source: "patentsview" | "uspto" = "patentsview"
): NormalizedPatentRecord | null {
  const patentNumber = cleanText(patent.patent_id ?? patent.patent_number);
  const title = cleanText(patent.patent_title);

  if (!patentNumber || !title) {
    return null;
  }

  const publicationDate = cleanText(patent.patent_date) || null;
  const inventors = uniqueValues(asArray(patent.inventors).map(inventorName)).join("; ");
  const assignees = uniqueValues(asArray(patent.assignees).map(assigneeName)).join("; ");
  const cpcCodes = uniqueValues([
    ...asArray(patent.cpc_current).map(cpcCode),
    ...asArray(patent.cpcs).map(cpcCode)
  ]).join("; ");
  const claimsText = asArray(patent.claims)
    .map((claim) => cleanText(claim.claim_text))
    .filter(Boolean)
    .join(" ");

  return {
    document_type: "patent",
    title,
    identifier: patentNumber,
    patent_number: patentNumber,
    inventors,
    authors_or_inventors: inventors,
    assignee: assignees || null,
    year: parseYear(patent.patent_year, publicationDate),
    publication_date: publicationDate,
    source,
    source_url: `${PATENTSVIEW_PATENT_RECORD_URL}/${encodeURIComponent(patentNumber)}/`,
    abstract: excerpt(patent.patent_abstract, 3000),
    claims_excerpt: excerpt(claimsText),
    jurisdictions: "US",
    cpc_codes: cpcCodes || null,
    download_status: "metadata_only",
    rights_status: "public_patent_metadata",
    notebooklm_ready: false,
    simulated: false,
    error: null
  };
}

function buildPatentsViewQuery(queries: string[]) {
  const titleQueries = queries.map((query) => ({
    _text_all: {
      patent_title: query
    }
  }));

  return titleQueries.length === 1 ? titleQueries[0] : { _or: titleQueries };
}

async function fetchPatentsView(params: {
  queries: string[];
  limit: number;
  apiKey: string;
}): Promise<PatentsViewResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(PATENTSVIEW_PATENT_SEARCH_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": params.apiKey
      },
      body: JSON.stringify({
        q: buildPatentsViewQuery(params.queries),
        f: [
          "patent_id",
          "patent_title",
          "patent_date",
          "patent_year",
          "patent_abstract",
          "inventors.inventor_name_first",
          "inventors.inventor_name_last",
          "assignees.assignee_organization",
          "cpc_current.cpc_group_id",
          "cpc_current.cpc_subgroup_id"
        ],
        o: {
          size: Math.min(Math.max(params.limit, 1), 50)
        },
        s: [
          {
            patent_date: "desc"
          }
        ]
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error(`PatentsView returned HTTP ${response.status}: ${response.statusText}.`);
    }

    return (await response.json()) as PatentsViewResponse;
  } finally {
    clearTimeout(timeout);
  }
}

export async function searchPatentMetadata(
  params: SearchPatentMetadataParams
): Promise<PatentSourceResult> {
  if (!params.enabled) {
    return {
      source: "patentsview",
      status: "DISABLED",
      records: [],
      warnings: [],
      errors: [],
      rawCount: 0
    };
  }

  const apiKey = process.env.PATENTSVIEW_API_KEY?.trim();
  if (!apiKey) {
    return {
      source: "patentsview",
      status: "DISABLED",
      records: [],
      warnings: [
        "ENABLE_PATENT_SEARCH=true but PATENTSVIEW_API_KEY is not set. Patent metadata search was skipped."
      ],
      errors: [],
      rawCount: 0
    };
  }

  const queries = uniqueQueries(params.query, params.expandedQueries).slice(0, 12);
  if (queries.length === 0) {
    return {
      source: "patentsview",
      status: "DISABLED",
      records: [],
      warnings: ["Patent metadata search skipped because no query terms were available."],
      errors: [],
      rawCount: 0
    };
  }

  try {
    const response = await fetchPatentsView({
      queries,
      limit: params.limit,
      apiKey
    });
    const patents = response.patents ?? [];
    const records = patents
      .map((patent) => normalizePatentsViewPatent(patent))
      .filter((record): record is NormalizedPatentRecord => Boolean(record))
      .slice(0, params.limit);

    return {
      source: "patentsview",
      status: "SUCCESS",
      records,
      warnings: [],
      errors: [],
      rawCount: response.total_hits ?? response.total_patent_count ?? response.count ?? patents.length
    };
  } catch (error) {
    return {
      source: "patentsview",
      status: "FAILED",
      records: [],
      warnings: [],
      errors: [error instanceof Error ? error.message : String(error)],
      rawCount: 0
    };
  }
}
