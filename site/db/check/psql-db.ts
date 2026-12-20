import { spawn } from "node:child_process";
import type { Db, Row, Statement } from "../../src/accounts/db.ts";
import type { MigrationDb } from "../../src/accounts/migrations.ts";

/** `value` as an SQL literal. Every parameter in the store's SQL carries a cast, so a quoted
 * literal takes the type a bound parameter would. */
function literal(value: unknown): string {
  if (value === null || value === undefined) return "null";
  return `'${String(value).replaceAll("'", "''")}'`;
}

/** The statement with its `$n` parameters written in as literals, in one pass, so no value is
 * read as a parameter itself. */
function inlined({ text, params }: Statement): string {
  return text.replace(/\$(\d+)/g, (_, index: string) => literal(params[Number(index) - 1]));
}

/** Whether the statement gives rows: a select, or a write with `returning`. */
const givesRows = (text: string) => /^\s*select\b|\breturning\b/i.test(text);

/** The statement printing its rows as one line of JSON (`jsonb_agg` turns each column into
 * what Neon's driver would parse it to), or an empty array for one that gives none. A write
 * may sit in a `with` only when it returns rows. */
const asJsonLine = (statement: Statement) =>
  givesRows(statement.text)
    ? `with q as (${inlined(statement)}) select coalesce(jsonb_agg(q), '[]'::jsonb) from q;`
    : `${inlined(statement)};\nselect '[]';`;

/** An error as Neon's driver gives one: Postgres' message, with its SQLSTATE as `code`. */
function psqlError(stderr: string): Error {
  const match = /ERROR:\s+([0-9A-Z]{5}):\s*(.*)/.exec(stderr);
  return Object.assign(new Error(match?.[2] ?? stderr.trim()), { code: match?.[1] });
}

/**
 * The database `database` reached as `user` by running `psql` once per call inside the Docker
 * container named `container`, over its loopback, where any login gets in without a password.
 * Each call is its own connection, as each of Neon's HTTP calls is.
 */
export function psqlDb(container: string, user: string, database: string) {
  const psql = ["exec", "-i", container, "psql", "--host", "127.0.0.1"];
  const login = ["--username", user, "--dbname", database];

  /** Runs `script` in one psql session, answering one line per row printed. */
  function run(script: string): Promise<string[]> {
    return new Promise((resolve, reject) => {
      const child = spawn(
        "docker",
        [...psql, ...login, "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1"],
        {
          stdio: ["pipe", "pipe", "pipe"],
        },
      );
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (chunk) => {
        stdout += chunk;
      });
      child.stderr.on("data", (chunk) => {
        stderr += chunk;
      });
      child.on("error", reject);
      child.on("close", (status) => {
        if (status === 0) resolve(stdout.split("\n").filter(Boolean));
        else reject(psqlError(stderr));
      });
      child.stdin.end(`\\set VERBOSITY verbose\n${script}`);
    });
  }

  const rowsOf = (line: string | undefined): Row[] => (line ? JSON.parse(line) : []);

  const db: Db = {
    async query(text, params) {
      return rowsOf((await run(asJsonLine({ text, params })))[0]);
    },
    async transaction(statements) {
      const lines = await run(`begin;\n${statements.map(asJsonLine).join("\n")}\ncommit;\n`);
      return statements.map((_, index) => rowsOf(lines[index]));
    },
  };

  // A migration's work is queued and sent as one transaction in one session, so what can't run in
  // one (`create index concurrently`) fails here as in `db:migrate`. A select is answered by a
  // rolled-back rehearsal of the queue up to it; the check runs alone, so the real run sees the same.
  const migrationDb: MigrationDb = {
    async transaction(work) {
      const queued: string[] = [];
      const result = await work({
        async query(text, params) {
          // Without params, a file of statements is sent as it is: its text may hold `$`.
          if (!params) {
            queued.push(`${text}\n;`);
            return [];
          }
          const statement = asJsonLine({ text, params });
          const rehearsal = givesRows(text)
            ? await run(`begin;\n${[...queued, statement].join("\n")}\nrollback;\n`)
            : [];
          queued.push(statement);
          return rowsOf(rehearsal.at(-1));
        },
      });
      await run(`begin;\n${queued.join("\n")}\ncommit;\n`);
      return result;
    },
  };

  return { db, migrationDb };
}
