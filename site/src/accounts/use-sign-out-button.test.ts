import { signOut } from "next-auth/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useSignOutButton } from "@/accounts/use-sign-out-button";

vi.mock("next-auth/react", () => ({ signOut: vi.fn(async () => undefined) }));

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useSignOutButton", () => {
  it("signs out to the start page", () => {
    useSignOutButton().signOut();
    expect(signOut).toHaveBeenCalledWith({ redirectTo: "/" });
  });

  it("logs a failed sign-out by its message", async () => {
    vi.mocked(signOut).mockRejectedValueOnce(new Error("offline"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    useSignOutButton().signOut();
    await vi.waitFor(() =>
      expect(warn).toHaveBeenCalledWith("sign_out_failed", { error: "offline" }),
    );
  });
});
