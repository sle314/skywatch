import { describe, expect, it } from "vitest";
import { memoryRevisionStore } from "@/accounts/memory-revision-store";
import { ROUTE_COMPARISON, ROUTE_DRAFT } from "@/accounts/revision-kinds";
import {
  COMPARISON_SAMPLES,
  DRAFT_SAMPLES,
  revisionStoreContract,
} from "@/accounts/revision-store.contract";

for (const [name, kind, samples] of [
  ["route draft", ROUTE_DRAFT, DRAFT_SAMPLES],
  ["comparison", ROUTE_COMPARISON, COMPARISON_SAMPLES],
] as const) {
  describe(`memory ${name} store`, () => {
    revisionStoreContract(
      samples,
      () => memoryRevisionStore(kind),
      (store, owner) => store.putUnreadable(owner),
      (store, owner) => store.storesAny(owner),
    );
  });
}

describe("memory revision store", () => {
  it("answers unavailable while made unreachable, changing nothing", async () => {
    const store = memoryRevisionStore(ROUTE_DRAFT);
    const saved = await store.save("alice", DRAFT_SAMPLES.first, "replace");
    store.setUnavailable(true);
    const unavailable = { ok: false, error: "unavailable" };
    expect(await store.get("alice")).toEqual(unavailable);
    expect(await store.save("alice", DRAFT_SAMPLES.second, "replace")).toEqual(unavailable);
    expect(await store.remove("alice", "replace")).toEqual(unavailable);
    store.setUnavailable(false);
    expect(await store.get("alice")).toEqual(saved);
  });
});
