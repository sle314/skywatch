import { describe, expect, it } from "vitest";
import { signInFailed, withoutSignInError } from "@/accounts/sign-in-error-notice.helpers";

describe("signInFailed", () => {
  it.each(["OAuthCallbackError", "AccessDenied", "Configuration", "MissingCSRF"])(
    "is true for Auth.js's %s",
    (code) => {
      expect(signInFailed(code)).toBe(true);
    },
  );

  it.each([
    ["no error", null],
    ["an empty error", ""],
    ["an unknown code", "Whatever"],
    ["a code in another case", "oauthcallbackerror"],
  ])("is false for %s", (_, error) => {
    expect(signInFailed(error)).toBe(false);
  });
});

describe("withoutSignInError", () => {
  it("drops the error and keeps the rest of the address", () => {
    expect(withoutSignInError("https://example.com/?date=2026-12-21&error=AccessDenied#top")).toBe(
      "/?date=2026-12-21#top",
    );
  });

  it("leaves no bare question mark", () => {
    expect(withoutSignInError("https://example.com/?error=OAuthCallbackError")).toBe("/");
  });
});
