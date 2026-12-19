import { afterEach, describe, expect, it, vi } from "vitest";
import { pageStorage, tabStorage } from "@/shared/page-storage";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("pageStorage", () => {
  it("hands back the page's storage", () => {
    const storage = { getItem: () => null };
    vi.stubGlobal("localStorage", storage);
    expect(pageStorage()).toBe(storage);
  });

  it("is null when the browser blocks site data", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("The operation is insecure.", "SecurityError");
      },
    });
    try {
      expect(pageStorage()).toBeNull();
    } finally {
      if (original) Object.defineProperty(globalThis, "localStorage", original);
      else Reflect.deleteProperty(globalThis, "localStorage");
    }
    expect(warn).toHaveBeenCalledWith("storage_unavailable", {
      storage: "localStorage",
      error: "The operation is insecure.",
    });
  });

  it("is null where the browser leaves storage out", () => {
    vi.stubGlobal("localStorage", null);
    expect(pageStorage()).toBeNull();
  });
});

describe("tabStorage", () => {
  it("hands back the tab's storage, not the page's", () => {
    const tab = { getItem: () => null };
    vi.stubGlobal("sessionStorage", tab);
    vi.stubGlobal("localStorage", { getItem: () => null });
    expect(tabStorage()).toBe(tab);
  });

  it("is null when the browser blocks site data", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const original = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
    Object.defineProperty(globalThis, "sessionStorage", {
      configurable: true,
      get() {
        throw new DOMException("The operation is insecure.", "SecurityError");
      },
    });
    try {
      expect(tabStorage()).toBeNull();
    } finally {
      if (original) Object.defineProperty(globalThis, "sessionStorage", original);
      else Reflect.deleteProperty(globalThis, "sessionStorage");
    }
    expect(warn).toHaveBeenCalledWith("storage_unavailable", {
      storage: "sessionStorage",
      error: "The operation is insecure.",
    });
  });
});
