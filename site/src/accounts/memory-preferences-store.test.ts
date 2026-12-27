import { describe } from "vitest";
import { memoryPreferencesStore } from "@/accounts/memory-preferences-store";
import { preferencesStoreContract } from "@/accounts/preferences-store.contract";

describe("memory preferences store", () => {
  preferencesStoreContract(memoryPreferencesStore, (store, owner, value) =>
    store.putRaw(owner, value),
  );
});
