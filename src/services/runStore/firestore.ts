import type { KorpusRun, RunStore } from "../runTypes";

export class FirestoreRunStore implements RunStore {
  private readonly projectId = process.env.FIRESTORE_PROJECT_ID?.trim();

  async getRun(_runId: string): Promise<KorpusRun | null> {
    this.fail();
  }

  async getRunByIdempotencyKey(
    _userEmail: string,
    _idempotencyKey: string
  ): Promise<KorpusRun | null> {
    this.fail();
  }

  async createRun(_run: KorpusRun): Promise<void> {
    this.fail();
  }

  async updateRun(_runId: string, _patch: Partial<KorpusRun>): Promise<void> {
    this.fail();
  }

  private fail(): never {
    const suffix = this.projectId
      ? "The Firestore implementation is scaffolded but not wired for Milestone 1."
      : "Set FIRESTORE_PROJECT_ID and add the Firestore implementation before using this mode.";

    throw new Error(`KORPUS_RUN_STORE=firestore is not configured. ${suffix}`);
  }
}
