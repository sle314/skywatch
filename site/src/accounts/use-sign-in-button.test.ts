import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authClient } from "@/accounts/auth-client";
import { markSignInTab } from "@/accounts/sign-in-tab";
import { useSignInButton } from "@/accounts/use-sign-in-button";

vi.mock("@/accounts/auth-client", () => ({ authClient: { signIn: { social: vi.fn() } } }));
vi.mock("@/accounts/sign-in-tab", () => ({ markSignInTab: vi.fn() }));

const social = vi.mocked(authClient.signIn.social);
const replaceState = vi.fn();
const href = "https://example.test/compare?date=2026-12-21";
const failed = "/compare?date=2026-12-21&signInFailed=1";

beforeEach(() => {
  vi.stubGlobal("window", { location: { href }, history: { replaceState } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  social.mockReset();
  replaceState.mockReset();
});

describe("useSignInButton", () => {
  it("marks the tab and asks for Google's sign-in, coming back to this page", async () => {
    social.mockResolvedValue({ data: {}, error: null });
    await useSignInButton().signIn();
    expect(markSignInTab).toHaveBeenCalled();
    expect(social).toHaveBeenCalledWith({
      provider: "google",
      callbackURL: "/compare?date=2026-12-21",
      errorCallbackURL: failed,
    });
    expect(replaceState).not.toHaveBeenCalled();
  });

  it.each([
    ["refused", () => social.mockResolvedValue({ data: null, error: { status: 403 } })],
    ["rejected", () => social.mockRejectedValue(new Error("offline"))],
  ])("shows the notice when the start is %s", async (_, fail) => {
    fail();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await useSignInButton().signIn();
    expect(warn).toHaveBeenCalledWith("sign_in_start_failed", expect.any(Object));
    expect(replaceState).toHaveBeenCalledWith(null, "", failed);
  });
});
