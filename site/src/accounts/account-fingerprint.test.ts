import { describe, expect, it } from "vitest";
import { accountFingerprint } from "@/accounts/account-fingerprint";

describe("accountFingerprint", () => {
  it("is the same for one owner and secret, and differs for another owner or secret", () => {
    const tag = accountFingerprint("google:1", "secret");
    expect(tag).toBe(accountFingerprint("google:1", "secret"));
    expect(tag).not.toBe(accountFingerprint("google:2", "secret"));
    expect(tag).not.toBe(accountFingerprint("google:1", "other secret"));
  });

  it("is 16 URL-safe characters that hold nothing of the owner id", () => {
    const tag = accountFingerprint("google:1234567890", "secret");
    expect(tag).toMatch(/^[A-Za-z0-9_-]{16}$/);
    expect(tag).not.toContain("1234567890");
  });
});
