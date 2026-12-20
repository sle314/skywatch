import { describe, expect, it } from "vitest";
import {
  CREATE_MIGRATIONS_TABLE,
  IS_APPLIED,
  LOCK_MIGRATIONS,
  LOCK_TIMEOUT,
  type Migration,
  type MigrationDb,
  migrate,
  RECORD_APPLIED,
} from "@/accounts/migrations";

/** A transaction-scoped advisory lock shared by every session given it: taking it waits until
 * it is free. */
function advisoryLock() {
  let held: Promise<void> | null = null;
  let free = () => {};
  return {
    async take() {
      while (held) await held;
      held = new Promise((resolve) => {
        free = resolve;
      });
    },
    release() {
      held = null;
      free();
    },
  };
}

/** A database session that records each transaction's statements and the versions committed,
 * failing any migration whose text is in `failing`; sessions given the same `applied` and
 * `lock` share a database. */
function fakeDb(applied: string[] = [], failing: string[] = [], lock = advisoryLock()) {
  const transactions: string[][] = [];
  const db: MigrationDb = {
    async transaction(work) {
      const statements: string[] = [];
      transactions.push(statements);
      const recorded: string[] = [];
      let locked = false;
      try {
        const result = await work({
          async query(text, params) {
            statements.push(text);
            // Gives another run the chance to interleave, as a real round trip would.
            await Promise.resolve();
            if (text === LOCK_MIGRATIONS) {
              await lock.take();
              locked = true;
            }
            if (failing.includes(text)) throw new Error("syntax error");
            const version = String(params?.[0]);
            if (text === IS_APPLIED) return applied.includes(version) ? [{ "?column?": 1 }] : [];
            if (text === RECORD_APPLIED) {
              // As the table's primary key would.
              if (applied.includes(version)) throw new Error("duplicate key value");
              recorded.push(version);
            }
            return [];
          },
        });
        applied.push(...recorded);
        return result;
      } finally {
        if (locked) lock.release();
      }
    },
  };
  return { db, transactions, applied };
}

const one: Migration = { version: "0001_city_lists", sql: "create table a ()" };
const two: Migration = { version: "0002_more", sql: "create table b ()" };
const applying = (sql: string) => [
  LOCK_TIMEOUT,
  LOCK_MIGRATIONS,
  CREATE_MIGRATIONS_TABLE,
  IS_APPLIED,
  sql,
  RECORD_APPLIED,
];

describe("migrate", () => {
  it("applies files in version order, each under the lock with its record in one transaction", async () => {
    const { db, transactions, applied } = fakeDb();
    expect(await migrate(db, [two, one])).toEqual(["0001_city_lists", "0002_more"]);
    expect(transactions).toEqual([applying(one.sql), applying(two.sql)]);
    expect(applied).toEqual(["0001_city_lists", "0002_more"]);
  });

  it("skips the files already applied, checked under the lock", async () => {
    const { db, transactions } = fakeDb(["0001_city_lists"]);
    expect(await migrate(db, [one, two])).toEqual(["0002_more"]);
    expect(transactions[0]).toEqual(applying(one.sql).slice(0, 4));
    expect(await migrate(fakeDb(["0001_city_lists", "0002_more"]).db, [one, two])).toEqual([]);
  });

  it("stops at a file that fails, leaving it and the later ones unrecorded", async () => {
    const { db, transactions, applied } = fakeDb([], [two.sql]);
    const three = { version: "0003_last", sql: "create table c ()" };
    await expect(migrate(db, [one, two, three])).rejects.toThrow("syntax error");
    expect(applied).toEqual(["0001_city_lists"]);
    expect(transactions.flat()).not.toContain(three.sql);
  });

  it("lets two runs at once take turns, so each file is applied once", async () => {
    const applied: string[] = [];
    const lock = advisoryLock();
    const first = fakeDb(applied, [], lock);
    const second = fakeDb(applied, [], lock);
    const runs = await Promise.all([migrate(first.db, [one, two]), migrate(second.db, [one, two])]);
    expect(runs.flat().sort()).toEqual(["0001_city_lists", "0002_more"]);
    expect(applied).toEqual(["0001_city_lists", "0002_more"]);
  });

  it("lets go of the lock when a file fails, so another run can go on", async () => {
    const applied: string[] = [];
    const lock = advisoryLock();
    await expect(migrate(fakeDb(applied, [one.sql], lock).db, [one])).rejects.toThrow();
    expect(await migrate(fakeDb(applied, [], lock).db, [one])).toEqual(["0001_city_lists"]);
  });
});
