import { afterEach, describe, expect, it, vi } from "vitest";
import { siteAddress } from "@/shared/site-url";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("siteAddress", () => {
  it("reads a full address", () => {
    expect(siteAddress("https://example.org")?.href).toBe("https://example.org/");
  });

  it("is missing when the address isn't set", () => {
    expect(siteAddress(undefined)).toBeUndefined();
    expect(siteAddress("")).toBeUndefined();
  });

  it("warns and leaves the address out when it isn't a web address", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(siteAddress("example.org")).toBeUndefined();
    expect(siteAddress("localhost:3000")).toBeUndefined();
    expect(warn).toHaveBeenCalledWith("site_url_invalid", { value: "example.org" });
  });
});
