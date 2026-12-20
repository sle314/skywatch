import { afterEach, describe, expect, it, vi } from "vitest";
import { createSessionRefresh } from "@/accounts/session-refresh";

afterEach(() => {
  vi.restoreAllMocks();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("createSessionRefresh", () => {
  it("reads the session once per page load, only when signed in", () => {
    const read = vi.fn(async () => new Response("{}"));
    const refresh = createSessionRefresh(read);
    refresh(null);
    expect(read).not.toHaveBeenCalled();
    refresh("account-a");
    refresh("account-a");
    refresh("account-b");
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("logs a failed renewal and goes on", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    createSessionRefresh(async () => new Response(null, { status: 500 }))("account-a");
    createSessionRefresh(async () => {
      throw new TypeError("Failed to fetch");
    })("account-a");
    await settle();
    expect(warn).toHaveBeenCalledWith("session_refresh_failed", { status: 500 });
    expect(warn).toHaveBeenCalledWith("session_refresh_failed", { error: "Failed to fetch" });
  });
});
