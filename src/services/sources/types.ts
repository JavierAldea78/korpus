export type SourceName = "openalex" | "crossref";

export type SourceSearchStatus = "SUCCESS" | "PARTIAL" | "FAILED" | "DISABLED";

export type NormalizedPaperRecord = {
  document_type: "paper";
  title: string;
  identifier: string | null;
  doi: string | null;
  openalex_id: string | null;
  authors_or_inventors: string;
  assignee: null;
  year: number | null;
  source: SourceName;
  source_url: string;
  doi_url: string | null;
  abstract: string | null;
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
  source: SourceName;
  status: SourceSearchStatus;
  records: NormalizedPaperRecord[];
  errors: string[];
  warnings: string[];
  rawCount?: number;
};
