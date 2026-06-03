# Korpus

Korpus turns an R&D question into a legally traceable NotebookLM-ready corpus.

This is a standalone Next.js app. It is not ORBITA, does not use Streamlit, and does not claim a direct NotebookLM integration. Korpus creates a Google Drive folder structure and uploads generated Markdown, CSV, and JSON files that the user can manually import into NotebookLM.

## Current milestone

Milestone 1 is implemented:

- Google sign-in with `openid`, `email`, `profile`, and `https://www.googleapis.com/auth/drive.file`.
- Authenticated Drive folder creation under `Korpus/<query_slug>/<timestamp>/`.
- Upload of NotebookLM-ready generated corpus files.
- Manifest and rights metadata for every generated corpus asset.
- In-memory run registry with status, Drive folder tracking, errors, and same-day idempotency.
- Live OpenAlex paper metadata search when `ENABLE_LIVE_SEARCH=true`.
- Semantic Scholar paper metadata enrichment when `ENABLE_SEMANTIC_SCHOLAR=true` and `SEMANTIC_SCHOLAR_API_KEY` is configured.
- Unpaywall OA resolution when `ENABLE_OA_RESOLUTION=true` and `UNPAYWALL_EMAIL` is set.
- Legal OA PDF download when `ENABLE_PDF_DOWNLOAD=true` and `eligible_for_pdf_download=true`.
- Metadata-only paper records in `paper_records.md`, `paper_records.csv`, `manifest.csv`, and `manifest.json`.
- Metadata-only patent records in `patent_records.md`, `patent_records.csv`, `manifest.csv`, and `manifest.json` when `ENABLE_PATENT_SEARCH=true` and a PatentsView API key is configured.
- Crossref remains disabled or scaffolded. Disabled connectors never return fake results.

## Local setup

1. Create Google OAuth credentials in Google Cloud Console.
2. Configure the OAuth consent screen.
3. Add this development redirect URI:

```text
http://localhost:3000/api/auth/callback/google
```

4. Enable the Google Drive API for the OAuth project.
5. Create `.env.local` from `.env.example`.
6. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `NEXTAUTH_SECRET`, and `NEXTAUTH_URL`.

Generate a local secret:

```bash
openssl rand -base64 32
```

On Windows PowerShell, this also works:

```powershell
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }))
```

Install and run:

```bash
npm install
npm run dev
```

> **Note**: Windows corporate environments may block Next/SWC native binaries; validate production build in Linux/Cloud Shell or Cloud Run.

Open:

```text
http://localhost:3000
```

## Scripts

```bash
npm run dev
npm run build
npm run typecheck
npm run test
```

## Environment variables

```env
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
NEXTAUTH_SECRET=
NEXTAUTH_URL=http://localhost:3000
KORPUS_APP_NAME=Korpus
KORPUS_ROOT_FOLDER_NAME=Korpus
KORPUS_RUN_STORE=memory
UNPAYWALL_EMAIL=
OPENALEX_MAILTO=
PATENTSVIEW_API_KEY=
SEMANTIC_SCHOLAR_API_KEY=
ENABLE_LIVE_SEARCH=true
ENABLE_SEMANTIC_SCHOLAR=false
ENABLE_OA_RESOLUTION=true
ENABLE_PDF_DOWNLOAD=true
ENABLE_PATENT_SEARCH=false
```

OAuth tokens are kept server-side in the encrypted NextAuth session token. Access tokens are not exposed to client-side code and are not logged.

## Run lifecycle

Each corpus build creates a server-side run record before touching Google Drive:

```text
PENDING -> RUNNING -> SUCCESS
```

If Drive folder creation or file upload fails, the run becomes:

```text
FAILED
```

The run stores the signed-in user email, original query, query slug, idempotency key, Drive folder ID/URL when available, generated file records, warnings, and a readable error message. If Drive folder creation succeeds but a later upload fails, the partial Drive folder and any already uploaded files remain attached to the failed run record.

## Idempotency

Korpus creates a deterministic idempotency key from:

```text
user email + normalized query + current UTC YYYY-MM-DD date
```

If the same user submits the same normalized query again on the same UTC day, Korpus returns the existing `PENDING`, `RUNNING`, or `SUCCESS` run instead of creating another Drive folder.

To intentionally create a duplicate same-day run, set `forceNew=true` in the build request body or tick `Force a new run for this query` in the UI:

```json
{
  "query": "solid state fermentation brewer's spent grain",
  "forceNew": true
}
```

Failed runs are not reused. A repeated non-forced request after a failed run creates a new run.

## Run store

Default:

```env
KORPUS_RUN_STORE=memory
```

Memory mode is suitable for local development and demos only. It is process-local and resets when the Next.js process restarts, so it is not durable across deployments, replicas, or restarts.

Future mode:

```env
KORPUS_RUN_STORE=firestore
FIRESTORE_PROJECT_ID=
```

Firestore mode is scaffolded but intentionally not wired in this milestone. It does not run locally by default and no `gcloud` commands or billable resources are created by this repository.

## Live Paper Metadata Search

KORPUS-002 adds live paper metadata search through the OpenAlex Works API when:

```env
ENABLE_LIVE_SEARCH=true
OPENALEX_MAILTO=you@example.com
```

`OPENALEX_MAILTO` is recommended for OpenAlex polite-pool contact metadata. If it is missing, Korpus still attempts OpenAlex search and records a warning in the run, README, corpus summary, and rights report.

Live search does:

- Search OpenAlex over the original query and deterministic expanded queries.
- Normalize real source metadata into Korpus paper records.
- Deduplicate by DOI, OpenAlex ID, then normalized title.
- Add metadata-only paper rows to `manifest.csv` and `manifest.json`.
- Generate NotebookLM-ready `03_PAPERS_METADATA_ONLY/paper_records.md`.

Live search does not:

- Download PDFs.
- Download full text.
- Bypass paywalls.
- Automate institutional login.
- Invent papers, DOIs, URLs, or evidence.

If `ENABLE_LIVE_SEARCH=false`, Korpus does not call external source APIs and the corpus summary states that live search was disabled.

## Semantic Scholar Metadata Enrichment

KORPUS-006 adds optional metadata-only enrichment through the official Semantic Scholar Academic Graph API when:

```env
ENABLE_SEMANTIC_SCHOLAR=true
SEMANTIC_SCHOLAR_API_KEY=your_semantic_scholar_api_key
```

Semantic Scholar calls are globally throttled in-process to one request every 1200ms, with no parallel Semantic Scholar requests. If Semantic Scholar returns a rate-limit response, Korpus records the source error and continues corpus generation without aggressive retries.

Semantic Scholar enrichment does:

- Search Semantic Scholar over the original query and deterministic expanded queries.
- Normalize paper metadata including Semantic Scholar ID, URL, venue, fields of study, citation counts, and influential citation counts.
- Deduplicate and merge against existing OpenAlex paper records by DOI, normalized title, and Semantic Scholar paper ID.
- Add Semantic Scholar metadata fields to `manifest.csv`, `manifest.json`, and `paper_records.md`.

Semantic Scholar enrichment does not:

- Download PDFs.
- Bypass paywalls.
- Use institutional authentication.
- Invent papers, DOIs, URLs, citation counts, or evidence.

If `ENABLE_SEMANTIC_SCHOLAR=false`, Semantic Scholar is not queried. If it is enabled but `SEMANTIC_SCHOLAR_API_KEY` is missing, Korpus records a warning and continues without Semantic Scholar data.

## Unpaywall OA Resolution

KORPUS-003 adds Unpaywall OA resolution for DOI paper records when:

```env
ENABLE_OA_RESOLUTION=true
UNPAYWALL_EMAIL=you@example.com
```

`UNPAYWALL_EMAIL` is required by the Unpaywall API. If it is missing, OA resolution is disabled with a warning.

OA resolution does:

- Resolve OA status for each deduplicated paper record with a DOI.
- Identify legal PDF candidates based on Unpaywall's `best_oa_location`.
- Update manifest and rights report with OA resolution metadata.
- Record eligibility for future legal PDF download.

OA resolution does not:

- Download PDFs (reserved for KORPUS-004).
- Bypass paywalls.
- Automate institutional login.

If `ENABLE_OA_RESOLUTION=false`, Unpaywall is not queried.

## Legal OA PDF Download

KORPUS-004 adds legal OA PDF download when:

```env
ENABLE_PDF_DOWNLOAD=true
```

PDF download does:

- Attempt download only for papers marked `eligible_for_pdf_download=true` by Unpaywall resolution.
- Verify content-type and PDF magic numbers to ensure file integrity.
- Upload successful downloads to the `02_PAPERS_OA/` Drive folder.
- Record download status, Drive links, and failures in the manifest and reports.

PDF download does not:

- Download closed-access PDFs.
- Bypass paywalls.
- Automate institutional login.

If `ENABLE_PDF_DOWNLOAD=false`, eligible candidates are identified but no downloads are attempted.

## Metadata-Only Records

Paper metadata rows are not treated as downloaded documents. Individual paper rows normally have blank Drive file IDs because they live inside `paper_records.md` and the manifest, not as standalone PDFs. Use `paper_records.md`, `corpus_summary.md`, and `manifest.csv` as NotebookLM sources for this milestone.

Legal OA PDFs are downloaded when available and stored in `02_PAPERS_OA/`. Closed-access papers remain metadata-only.

## Patent Metadata Search

KORPUS-005 adds metadata-only patent records through the official PatentsView PatentSearch API when:

```env
ENABLE_PATENT_SEARCH=true
PATENTSVIEW_API_KEY=your_patentsview_api_key
```

When patent search is disabled, Korpus does not call patent APIs and still generates empty `04_PATENTS/patent_records.md` and `patent_records.csv` files for traceability.

When patent search is enabled but `PATENTSVIEW_API_KEY` is missing, Korpus skips the external call, records a warning, and does not create simulated patent records.

Patent search does:

- Search PatentsView over the original query and deterministic expanded queries.
- Normalize real patent metadata into Korpus patent records.
- Deduplicate by patent number or identifier, then normalized title.
- Add metadata-only patent rows to `manifest.csv` and `manifest.json`.
- Generate NotebookLM-ready `04_PATENTS/patent_records.md`.

Patent search does not:

- Download patent PDFs.
- Download patent full text.
- Scrape Google Patents or other web pages.
- Invent patent numbers, assignees, claims, URLs, or evidence.

## Generated Drive structure

```text
Korpus/
  <query_slug>/
    <timestamp>/
      00_README/
        README_corpus.md
        notebooklm_import_instructions.md
        suggested_questions.md
      01_MANIFEST/
        manifest.csv
        manifest.json
        rights_report.json
      02_PAPERS_OA/
      03_PAPERS_METADATA_ONLY/
      04_PATENTS/
        patent_records.md
        patent_records.csv
      05_BRIEFING/
        corpus_summary.md
```

Korpus does not upload patent PDFs or patent full text in KORPUS-005.

## NotebookLM import

After generating a corpus:

1. Open the Drive folder link returned by Korpus.
2. Open NotebookLM.
3. Create a new notebook.
4. Choose Add source.
5. Choose Google Drive.
6. Select the generated corpus files from the Korpus Drive folder.

Only upload documents you have rights to use. Korpus does not bypass paywalls and does not download closed-access PDFs.

## Cloud Run preparation

This repository includes a Dockerfile but does not execute deployment commands.

Deployment outline:

```bash
docker build -t korpus .
```

Deploy to Cloud Run using your normal Google Cloud release process, set environment variables from `cloudrun.env.example`, and store secrets in Secret Manager. After deployment, add this redirect URI to the OAuth client:

```text
https://YOUR-CLOUD-RUN-URL/api/auth/callback/google
```

Do not commit credentials or `.env.local`.

## Future milestones

- OpenAlex/Crossref metadata search and manifest population.
- Crossref supplementary metadata search if needed.
- Unpaywall OA resolution using `UNPAYWALL_EMAIL`.
- Legal OA PDF download only when a lawful PDF URL is available.
- Patent PDF retrieval, only if a future legal download policy is defined.
- Durable Firestore run store for multi-instance deployments.
- Cloud Tasks or Cloud Run Jobs for long-running corpus generation.
