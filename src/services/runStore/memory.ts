import type { KorpusRun, RunStore } from "../runTypes";

function cloneRun(run: KorpusRun): KorpusRun {
  return {
    ...run,
    filesCreated: run.filesCreated.map((file) => ({ ...file })),
    warnings: [...run.warnings],
    sourceErrors: [...run.sourceErrors]
  };
}

export class InMemoryRunStore implements RunStore {
  private readonly runs = new Map<string, KorpusRun>();
  private readonly idempotencyIndex = new Map<string, string>();

  async getRun(runId: string): Promise<KorpusRun | null> {
    const run = this.runs.get(runId);
    return run ? cloneRun(run) : null;
  }

  async getRunByIdempotencyKey(
    userEmail: string,
    idempotencyKey: string
  ): Promise<KorpusRun | null> {
    const indexKey = this.indexKey(userEmail, idempotencyKey);
    const runId = this.idempotencyIndex.get(indexKey);

    if (!runId) {
      return null;
    }

    return this.getRun(runId);
  }

  async createRun(run: KorpusRun): Promise<void> {
    const storedRun = cloneRun(run);
    this.runs.set(run.runId, storedRun);
    this.idempotencyIndex.set(this.indexKey(run.userEmail, run.idempotencyKey), run.runId);
  }

  async updateRun(runId: string, patch: Partial<KorpusRun>): Promise<void> {
    const existingRun = this.runs.get(runId);

    if (!existingRun) {
      throw new Error(`Run not found: ${runId}`);
    }

    const nextRun: KorpusRun = {
      ...existingRun,
      ...patch,
      updatedAt: patch.updatedAt ?? new Date().toISOString(),
      filesCreated: patch.filesCreated
        ? patch.filesCreated.map((file) => ({ ...file }))
        : existingRun.filesCreated.map((file) => ({ ...file })),
      warnings: patch.warnings ? [...patch.warnings] : [...existingRun.warnings],
      sourceErrors: patch.sourceErrors ? [...patch.sourceErrors] : [...existingRun.sourceErrors]
    };

    this.runs.set(runId, nextRun);
    this.idempotencyIndex.set(this.indexKey(nextRun.userEmail, nextRun.idempotencyKey), runId);
  }

  private indexKey(userEmail: string, idempotencyKey: string): string {
    return `${userEmail.trim().toLowerCase()}::${idempotencyKey}`;
  }
}
