import { readdir, readFile } from "node:fs/promises";
import type { Migration } from "../src/accounts/migrations.ts";

const DIR = new URL("./migrations/", import.meta.url);

/** Every `db/migrations/*.sql`, named by its file name without `.sql`. */
export async function migrationFiles(): Promise<Migration[]> {
  const names = (await readdir(DIR)).filter((name) => name.endsWith(".sql"));
  return Promise.all(
    names.map(async (name) => ({
      version: name.slice(0, -".sql".length),
      sql: await readFile(new URL(name, DIR), "utf8"),
    })),
  );
}
