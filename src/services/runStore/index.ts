import { getRunStoreMode } from "../../lib/env";
import type { RunStore } from "../runTypes";
import { FirestoreRunStore } from "./firestore";
import { InMemoryRunStore } from "./memory";

const globalRunStore = globalThis as unknown as {
  __korpusMemoryRunStore?: InMemoryRunStore;
  __korpusFirestoreRunStore?: FirestoreRunStore;
};

export function getRunStore(): RunStore {
  const mode = getRunStoreMode();

  if (mode === "firestore") {
    globalRunStore.__korpusFirestoreRunStore ??= new FirestoreRunStore();
    return globalRunStore.__korpusFirestoreRunStore;
  }

  globalRunStore.__korpusMemoryRunStore ??= new InMemoryRunStore();
  return globalRunStore.__korpusMemoryRunStore;
}
