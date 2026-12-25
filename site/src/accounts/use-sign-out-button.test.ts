import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authClient } from "@/accounts/auth-client";
import { useSignOutButton } from "@/accounts/use-sign-out-button";

vi.mock("@/accounts/auth-client", () => ({ authClient: { signOut: vi.fn() } }));

const signOut = vi.mocked(authClient.signOut);
const assign = vi.fn();

beforeEach(() => {
  vi.stubGlobal("window", { location: { assign } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  signOut.mockReset();
  assign.mockReset();
});

describe("useSignOutButton", () => {
  it("signs out, then loads the start page", async () => {
    signOut.mockResolvedValue({ data: { success: true }, error: null });
    await useSignOutButton().signOut();
    expect(signOut).toHaveBeenCalled();
    expect(assign).toHaveBeenCalledWith("/");
  });

  it.each([
    ["refused", () => signOut.mockResolvedValue({ data: null, error: { status: 403 } })],
    ["rejected", () => signOut.mockRejectedValue(new Error("offline"))],
  ])("still loads the start page when signing out is %s, logging it", async (_, fail) => {
    fail();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await useSignOutButton().signOut();
    expect(warn).toHaveBeenCalledWith("sign_out_failed", expect.any(Object));
    expect(assign).toHaveBeenCalledWith("/");
  });
});
