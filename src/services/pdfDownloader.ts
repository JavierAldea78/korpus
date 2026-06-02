import type { NormalizedPaperRecord } from "./sources/types";

export type PdfDownloadResult = {
  success: boolean;
  content?: Buffer;
  fileName?: string;
  error?: string;
  pdfSourceUrl?: string;
};

export type PdfBatchDownloadResult = {
  downloadedCount: number;
  failedCount: number;
  skippedCount: number;
  results: PdfDownloadResult[];
  failedRecords: Array<{
    title: string;
    identifier: string;
    source_url: string;
    attempted_pdf_url: string;
    reason: string;
    timestamp: string;
  }>;
};

const DOWNLOAD_TIMEOUT_MS = 30000; // 30 seconds
const MAX_PDF_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

export function createPdfFileName(record: NormalizedPaperRecord): string {
  if (record.doi) {
    return `${record.doi.replace(/[\/\\]/g, "_")}.pdf`;
  }
  
  const safeTitle = record.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .slice(0, 50);
  
  const id = record.openalex_id?.split("/").pop() || "unknown";
  return `${safeTitle}_${id}.pdf`;
}

export async function downloadEligiblePdf(
  record: NormalizedPaperRecord
): Promise<PdfDownloadResult> {
  const pdfUrl = record.unpaywall_best_pdf_url;
  
  if (!pdfUrl) {
    return { success: false, error: "Missing PDF URL", pdfSourceUrl: "" };
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);

    const response = await fetch(pdfUrl, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Korpus/1.0 (https://github.com/JavierAldea78/korpus; mailto:gemini-cli@google.com)"
      }
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      return {
        success: false,
        error: `HTTP ${response.status} ${response.statusText}`,
        pdfSourceUrl: pdfUrl
      };
    }

    const contentType = response.headers.get("content-type")?.toLowerCase() || "";
    if (!contentType.includes("application/pdf") && !contentType.includes("binary/octet-stream")) {
       // Check if it's HTML - likely a paywall or landing page
       if (contentType.includes("text/html")) {
         return {
           success: false,
           error: `Invalid content type: ${contentType} (likely a landing page or paywall)`,
           pdfSourceUrl: pdfUrl
         };
       }
       // We'll be strict and only accept PDF or octet-stream if it's large enough/looks like PDF
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (buffer.length === 0) {
      return { success: false, error: "Empty PDF file", pdfSourceUrl: pdfUrl };
    }

    if (buffer.length > MAX_PDF_SIZE_BYTES) {
      return { 
        success: false, 
        error: `PDF too large: ${(buffer.length / 1024 / 1024).toFixed(2)} MB`, 
        pdfSourceUrl: pdfUrl 
      };
    }

    // Basic PDF magic number check: %PDF-
    if (buffer.slice(0, 4).toString() !== "%PDF") {
      return { 
        success: false, 
        error: "File does not start with PDF magic number", 
        pdfSourceUrl: pdfUrl 
      };
    }

    return {
      success: true,
      content: buffer,
      fileName: createPdfFileName(record),
      pdfSourceUrl: pdfUrl
    };
  } catch (error) {
    let message = error instanceof Error ? error.message : String(error);
    if (error instanceof Error && error.name === "AbortError") {
      message = "Download timed out";
    }
    return { success: false, error: message, pdfSourceUrl: pdfUrl };
  }
}

export async function downloadEligiblePdfs(
  records: NormalizedPaperRecord[],
  enabled: boolean
): Promise<PdfBatchDownloadResult> {
  const result: PdfBatchDownloadResult = {
    downloadedCount: 0,
    failedCount: 0,
    skippedCount: 0,
    results: [],
    failedRecords: []
  };

  if (!enabled) {
    result.skippedCount = records.length;
    return result;
  }

  for (const record of records) {
    const isEligible = 
      record.document_type === "paper" &&
      record.eligible_for_pdf_download === true &&
      !!record.unpaywall_best_pdf_url;

    if (!isEligible) {
      result.skippedCount++;
      continue;
    }

    const downloadResult = await downloadEligiblePdf(record);
    result.results.push(downloadResult);

    if (downloadResult.success) {
      result.downloadedCount++;
      record.download_status = "downloaded";
      record.pdf_downloaded_at = new Date().toISOString();
      record.pdf_source_url = downloadResult.pdfSourceUrl;
      record.notebooklm_ready = true;
      record.pdf_url = downloadResult.fileName || null; // This will be updated with Drive URL later in route
    } else {
      result.failedCount++;
      record.download_status = "failed";
      record.error = downloadResult.error || "Unknown download error";
      record.notebooklm_ready = false;
      
      result.failedRecords.push({
        title: record.title,
        identifier: record.identifier || "unknown",
        source_url: record.source_url,
        attempted_pdf_url: downloadResult.pdfSourceUrl || record.unpaywall_best_pdf_url || "unknown",
        reason: record.error,
        timestamp: new Date().toISOString()
      });
    }
  }

  return result;
}
