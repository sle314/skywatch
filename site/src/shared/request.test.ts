import { describe, expect, it } from "vitest";
import { clientIp, crossSite } from "@/shared/request";

describe("crossSite", () => {
  it("refuses other sites' pages only", () => {
    expect(crossSite(new Headers({ "sec-fetch-site": "cross-site" }))).toBe(true);
    expect(crossSite(new Headers({ "sec-fetch-site": "same-origin" }))).toBe(false);
    expect(crossSite(new Headers())).toBe(false);
  });
});

describe("clientIp", () => {
  it("takes the real IP, else the first forwarded hop, else a shared name", () => {
    const ip = (headers: Record<string, string>) => clientIp(new Headers(headers));
    expect(ip({ "x-forwarded-for": "203.0.113.9, 10.0.0.1", "x-real-ip": "198.51.100.4" })).toBe(
      "198.51.100.4",
    );
    expect(ip({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" })).toBe("203.0.113.9");
    expect(ip({})).toBe("unknown");
  });
});
