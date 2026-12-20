import { describe, expect, it } from "vitest";
import { concurrencyLimiter } from "@/shared/concurrency-limiter";

/** A task that runs until `finish` is called, recording how many ran at once. */
function tasks() {
  let open = 0;
  const seen = { mostOpen: 0, started: [] as number[] };
  const finishers = new Map<number, () => void>();
  const task = (id: number) => () =>
    new Promise<number>((resolve) => {
      open++;
      seen.mostOpen = Math.max(seen.mostOpen, open);
      seen.started.push(id);
      finishers.set(id, () => {
        open--;
        resolve(id);
      });
    });
  const finish = (id: number) => finishers.get(id)?.();
  return { task, finish, seen };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("concurrencyLimiter", () => {
  it("runs at most the limit at once, the rest in the order asked", async () => {
    const limiter = concurrencyLimiter(2);
    const { task, finish, seen } = tasks();
    const runs = [1, 2, 3, 4].map((id) => limiter.run(task(id)));
    await settle();
    expect(seen.started).toEqual([1, 2]);
    finish(2);
    await settle();
    expect(seen.started).toEqual([1, 2, 3]);
    finish(1);
    finish(3);
    await settle();
    finish(4);
    expect(await Promise.all(runs)).toEqual([1, 2, 3, 4]);
    expect(seen.mostOpen).toBe(2);
  });

  it("frees the slot of a task that fails", async () => {
    const limiter = concurrencyLimiter(1);
    await expect(limiter.run(() => Promise.reject(new Error("down")))).rejects.toThrow("down");
    expect(await limiter.run(async () => "next")).toBe("next");
  });

  it("never starts a waiting task whose signal is aborted, and lets the next one in", async () => {
    const limiter = concurrencyLimiter(1);
    const { task, finish, seen } = tasks();
    const first = limiter.run(task(1));
    const controller = new AbortController();
    const abandoned = limiter.run(task(2), { signal: controller.signal });
    const third = limiter.run(task(3));
    controller.abort();
    await expect(abandoned).rejects.toThrow();
    await settle();
    finish(1);
    await settle();
    finish(3);
    expect([await first, await third]).toEqual([1, 3]);
    expect(seen.started).toEqual([1, 3]);
  });

  it("refuses a task whose signal is already aborted", async () => {
    const limiter = concurrencyLimiter(1);
    let started = false;
    const run = limiter.run(
      async () => {
        started = true;
      },
      { signal: AbortSignal.abort() },
    );
    await expect(run).rejects.toThrow();
    expect(started).toBe(false);
  });

  it("starts a task asked first ahead of those waiting without it, never above the limit", async () => {
    const limiter = concurrencyLimiter(2);
    const { task, finish, seen } = tasks();
    const runs = [
      limiter.run(task(1)),
      limiter.run(task(2)),
      limiter.run(task(3)),
      limiter.run(task(4)),
      limiter.run(task(5), { first: true }),
      limiter.run(task(6), { first: true }),
    ];
    await settle();
    expect(seen.started).toEqual([1, 2]);
    finish(1);
    await settle();
    finish(5);
    await settle();
    expect(seen.started).toEqual([1, 2, 5, 6]);
    for (const id of [2, 6, 3, 4]) {
      finish(id);
      await settle();
    }
    expect(await Promise.all(runs)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(seen.started).toEqual([1, 2, 5, 6, 3, 4]);
    expect(seen.mostOpen).toBe(2);
  });
});
