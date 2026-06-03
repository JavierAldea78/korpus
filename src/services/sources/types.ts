export type PaperSourceName = "openalex" | "crossref" | "semantic_scholar";
export type PatentSourceName = "patentsview" | "uspto";
export type SourceName = PaperSourceName | PatentSourceName;

export type SourceSearchStatus = "SUCCESS" | "PARTIAL" | "FAILED" | "DISABLED" | "DISABLED_WITH_WARNING";

export type NormalizedPaperRecord = {
  document_type: "paper";
  title: string;
  identifier: string | null;
  doi: string | null;
  openalex_id: string | null;
  semantic_scholar_id?: string | null;
  authors_or_inventors: string;
  assignee: null;
  year: number | null;
  source: PaperSourceName;
  source_url: string;
  doi_url: string | null;
  abstract: string | null;
  semantic_scholar_url?: string | null;
  citation_count?: number | null;
  influential_citation_count?: number | null;
  venue?: string | null;
  fields_of_study?: string | null;
  oa_status: string | null;
  is_oa: boolean | null;
  pdf_url: string | null;
  download_status: "metadata_only" | "downloaded" | "failed";
  rights_status: "metadata_only" | "open_access_metadata" | "closed_or_unknown_metadata";
  requires_user_authentication: boolean;
  notebooklm_ready: boolean;
  simulated: false;
  error: string | null;

  // Unpaywall resolution fields
  unpaywall_is_oa?: boolean;
  unpaywall_oa_status?: string;
  unpaywall_best_pdf_url?: string;
  unpaywall_host_type?: string;
  unpaywall_license?: string;
  eligible_for_pdf_download?: boolean;

  // PDF download fields
  drive_file_id?: string;
  drive_url?: string;
  pdf_downloaded_at?: string;
  pdf_source_url?: string;
};

export type SourceSearchResult = {
  source: PaperSourceName;
  status: SourceSearchStatus;
  records: NormalizedPaperRecord[];
  errors: string[];
  warnings: string[];
  rawCount?: number;
};

export type NormalizedPatentRecord = {
  document_type: "patent";
  title: string;
  identifier: string;
  patent_number: string | null;
  inventors: string;
  authors_or_inventors: string;
  assignee: string | null;
  year: number | null;
  publication_date: string | null;
  source: PatentSourceName;
  source_url: string;
  abstract: string | null;
  claims_excerpt: string | null;
  jurisdictions: string | null;
  cpc_codes: string | null;
  download_status: "metadata_only";
  rights_status: "public_patent_metadata";
  notebooklm_ready: boolean;
  simulated: false;
  error: string | null;
};

export type PatentSourceResult = {
  source: PatentSourceName;
  status: SourceSearchStatus;
  records: NormalizedPatentRecord[];
  errors: string[];
  warnings: string[];
  rawCount?: number;
};
