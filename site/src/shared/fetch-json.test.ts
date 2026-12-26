import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchJson } from "@/shared/fetch-json";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchJson", () => {
  it("answers the JSON of a success, the response of an error status, and a body that isn't JSON", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ a: 1 }));
    expect(await fetchJson("https://service.example/")).toEqual({
      ok: true,
      status: 200,
      json: { a: 1 },
    });
    vi.stubGlobal("fetch", async () => new Response("busy", { status: 503 }));
    const failed = await fetchJson("https://service.example/");
    expect(failed).toMatchObject({ ok: false, failed: "status", status: 503 });
    expect(
      failed.ok === false && failed.failed === "status" && (await failed.response.text()),
    ).toBe("busy");
    vi.stubGlobal("fetch", async () => new Response(null, { status: 204 }));
    expect(await fetchJson("https://service.example/")).toEqual({
      ok: false,
      failed: "unreadable",
      status: 204,
    });
  });

  it("tells a call its caller called off from one that failed", async () => {
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      init.signal?.throwIfAborted();
      throw new TypeError("network down");
    });
    expect(await fetchJson("https://service.example/", { timeoutMs: 1000 })).toMatchObject({
      ok: false,
      failed: "network",
      aborted: false,
    });
    const caller = new AbortController();
    caller.abort();
    expect(await fetchJson("https://service.example/", { signal: caller.signal })).toMatchObject({
      ok: false,
      aborted: true,
    });
  });

  it("hands fetch the caller's signal joined to the timeout in a browser without AbortSignal.any", async () => {
    const any = AbortSignal.any;
    Reflect.deleteProperty(AbortSignal, "any");
    let received: AbortSignal | null | undefined;
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      received = init.signal;
      return Response.json({});
    });
    const caller = new AbortController();
    caller.abort();
    try {
      await fetchJson("https://service.example/", { signal: caller.signal, timeoutMs: 1000 });
    } finally {
      AbortSignal.any = any;
    }
    expect(received).not.toBe(caller.signal);
    expect(received?.aborted).toBe(true);
  });
});
