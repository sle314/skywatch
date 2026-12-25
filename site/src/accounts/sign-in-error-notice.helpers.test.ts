import { describe, expect, it } from "vitest";
import { signInFailed, withoutSignInError } from "@/accounts/sign-in-error-notice.helpers";

describe("signInFailed", () => {
  it("is true only with the site's own marker", () => {
    expect(signInFailed("?signInFailed=1")).toBe(true);
    expect(signInFailed("?signInFailed=1&error=access_denied")).toBe(true);
    expect(signInFailed("?error=access_denied")).toBe(false);
    expect(signInFailed("")).toBe(false);
  });
});

describe("withoutSignInError", () => {
  it("drops the marker and Better Auth's and Google's keys, keeping the rest and the hash", () => {
    expect(
      withoutSignInError(
        "https://example.com/?date=2026-12-21&signInFailed=1&error=access_denied&error_description=x#top",
      ),
    ).toBe("/?date=2026-12-21#top");
    expect(withoutSignInError("https://example.com/?signInFailed=1")).toBe("/");
  });
});
