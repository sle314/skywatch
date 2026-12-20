// Run by `scripts/db-check.sh` against a throwaway Postgres: the migrations, then the list
// store's shared contract through the store's own code and SQL, as on Neon.
import { beforeAll, describe, expect, it } from "vitest";
import { listStoreContract } from "../../src/accounts/list-store.contract.ts";
import { migrate } from "../../src/accounts/migrations.ts";
import { sqlListStore } from "../../src/accounts/neon-list-store.ts";
import { checked } from "../../src/cities/checked-list.fixture.ts";
import { migrationFiles } from "../migration-files.ts";
import { psqlDb } from "./psql-db.ts";

const container = process.env.DB_CHECK_CONTAINER;
if (!container) throw new Error("db_check_container_missing: run scripts/db-check.sh");
const { db, migrationDb } = psqlDb(container);

const emptyTable = async () => {
  await db.query("delete from city_lists", []);
  return sqlListStore(db);
};

beforeAll(async () => {
  const files = await migrationFiles();
  expect(await migrate(migrationDb, files)).toEqual(files.map((file) => file.version).sort());
  expect(await migrate(migrationDb, files)).toEqual([]);
});

describe("list store on Postgres", () => {
  listStoreContract(emptyTable);

  it("places a new list after the others and keeps a replaced one's place", async () => {
    const store = await emptyTable();
    const oslo = { id: "1", name: "Oslo", country: "Norway", latitude: 59.9, longitude: 10.7 };
    const list = (id: string, name: string) => checked({ id, name, cities: [oslo] });
    await store.save("alice", list("a", "First"));
    await store.save("alice", list("b", "Second"));
    await store.save("alice", list("a", "First again"));
    await store.save("bob", list("c", "Bob's"));
    const positions = await db.query(
      "select owner, id, position from city_lists order by owner, position",
      [],
    );
    expect(positions).toEqual([
      { owner: "alice", id: "a", position: 0 },
      { owner: "alice", id: "b", position: 1 },
      { owner: "bob", id: "c", position: 0 },
    ]);
  });

  it("stores `start` as a date and the places as jsonb", async () => {
    const store = await emptyTable();
    await store.save(
      "alice",
      checked({
        id: "a",
        name: "Trip",
        start: "2027-03-28",
        cities: [
          { id: "1", name: 'O\'Hare \\ "x"', country: "", latitude: 1, longitude: 2, day: 3 },
        ],
      }),
    );
    const [row] = await db.query(
      "select pg_typeof(start)::text as start_type, jsonb_typeof(cities) as cities_type from city_lists",
      [],
    );
    expect(row).toEqual({ start_type: "date", cities_type: "array" });
  });
});
