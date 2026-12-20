import { describe, expect, it, vi } from "vitest";
import { createSignedInStore } from "@/accounts/signed-in-store";

describe("signed-in store", () => {
  it("is unknown until the header publishes, then notifies on each change", () => {
    const store = createSignedInStore();
    const listener = vi.fn();
    store.subscribe(listener);
    expect(store.getSnapshot()).toBe("unknown");
    expect(store.getServerSnapshot()).toBe("unknown");
    store.publish("account-a");
    expect(store.getSnapshot()).toBe("signedIn");
    store.publish("account-a");
    expect(listener).toHaveBeenCalledTimes(1);
    store.publish(null);
    expect(store.getSnapshot()).toBe("signedOut");
  });

  it("holds the signed-in account's fingerprint, and none once signed out or expired", () => {
    const store = createSignedInStore();
    expect(store.account()).toBeNull();
    store.publish("account-a");
    expect(store.account()).toBe("account-a");
    store.publish(null);
    expect(store.account()).toBeNull();
    store.publish("account-a");
    store.expire();
    expect(store.account()).toBeNull();
  });

  it("keeps an expired session expired when the header says signed out again", () => {
    const store = createSignedInStore();
    store.publish("account-a");
    store.expire();
    expect(store.getSnapshot()).toBe("expired");
    store.publish(null);
    expect(store.getSnapshot()).toBe("expired");
    store.publish("account-a");
    expect(store.getSnapshot()).toBe("expired");
    expect(store.account()).toBeNull();
  });

  it("expires, notifying, when the header turns to another account", () => {
    const store = createSignedInStore();
    const listener = vi.fn();
    store.publish("account-a");
    store.subscribe(listener);
    store.publish("account-b");
    expect(store.getSnapshot()).toBe("expired");
    expect(store.account()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("stops notifying once unsubscribed", () => {
    const store = createSignedInStore();
    const listener = vi.fn();
    store.subscribe(listener)();
    store.publish("account-a");
    expect(listener).not.toHaveBeenCalled();
  });
});
