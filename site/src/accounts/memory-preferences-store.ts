import { readPreferences } from "@/accounts/preferences";
import type { PreferencesResult, PreferencesStore } from "@/accounts/preferences-store";
import { isRecord } from "@/shared/json";

/** An in-memory `PreferencesStore` for tests. */
export interface MemoryPreferencesStore extends PreferencesStore {
  /** Stores `value` for `owner` as is, as a database row written by another version might hold. */
  putRaw(owner: string, value: unknown): void;
}

export function memoryPreferencesStore(): MemoryPreferencesStore {
  const stored = new Map<string, unknown>();
  const answer = (owner: string): PreferencesResult => ({
    ok: true,
    preferences: readPreferences(stored.get(owner)),
  });
  return {
    get: async (owner) => answer(owner),
    async save(owner, preferences) {
      const before = stored.get(owner);
      stored.set(owner, {
        ...(isRecord(before) && !Array.isArray(before) ? before : {}),
        ...structuredClone(preferences),
      });
      return answer(owner);
    },
    putRaw: (owner, value) => stored.set(owner, value),
  };
}
