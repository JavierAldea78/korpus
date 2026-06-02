import assert from "node:assert/strict";
import { createIdempotencyKey } from "../src/services/idempotency";
import {
  createPendingRun,
  getReusableRun,
  toGeneratedFileRecord
} from "../src/services/runLifecycle";
import { InMemoryRunStore } from "../src/services/runStore/memory";
import type { UploadedCorpusFile } from "../src/services/types";

export async function runRunLifecycleTests() {
  const store = new InMemoryRunStore();
  const now = new Date("2026-06-02T08:00:00.000Z");
  const idempotencyKey = createIdempotencyKey(
    "researcher@example.com",
    "solid state fermentation brewer's spent grain",
    now
  );
  const run = createPendingRun({
    userEmail: "researcher@example.com",
    query: "solid state fermentation brewer's spent grain",
    now,
    idempotencyKey
  });

  assert.equal(run.status, "PENDING");
  await store.createRun(run);
  await store.updateRun(run.runId, { status: "RUNNING" });
  assert.equal((await store.getRun(run.runId))?.status, "RUNNING");

  const uploadedFile: UploadedCorpusFile = {
    key: "manifest_csv",
    fileName: "manifest.csv",
    relativePath: "01_MANIFEST/manifest.csv",
    folderKey: "manifest",
    mimeType: "text/csv",
    content: "a,b\n",
    notebooklmReady: true,
    driveFileId: "drive-file-id",
    driveUrl: "https://drive.google.com/file/d/drive-file-id/view"
  };

  await store.updateRun(run.runId, {
    status: "SUCCESS",
    filesCreated: [toGeneratedFileRecord(uploadedFile)]
  });

  const successfulRun = await store.getRun(run.runId);
  assert.equal(successfulRun?.status, "SUCCESS");
  assert.equal(successfulRun?.filesCreated[0]?.name, "manifest.csv");

  const duplicateRun = await getReusableRun(
    store,
    "researcher@example.com",
    idempotencyKey,
    false
  );
  assert.equal(duplicateRun?.runId, run.runId);

  const forcedRun = await getReusableRun(store, "researcher@example.com", idempotencyKey, true);
  assert.equal(forcedRun, null);
}
