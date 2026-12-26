import { errorMessage } from "@/shared/error-message";
import { isRecord } from "@/shared/json";

/** A row as the database driver gives it, keyed by column name. */
export type Row = Record<string, unknown>;

export interface Statement {
  text: string;
  params: unknown[];
}

/**
 * The little the list store needs from a database: one statement, or several in one
 * transaction sent as a single batch (no reads between them, so no branching in between).
 * Either rejects with an error carrying Postgres' `code` when a statement fails.
 */
export interface Db {
  query(text: string, params: unknown[]): Promise<Row[]>;
  transaction(statements: Statement[]): Promise<Row[][]>;
}

/** The Postgres error code a failed statement carries, or null when the database wasn't reached. */
export function pgErrorCode(error: unknown): string | null {
  return isRecord(error) && typeof error.code === "string" ? error.code : null;
}

/** Logs a store call that failed: with a code Postgres refused the statement, a bug, so an error;
 * without one the database couldn't be reached, so a warning. */
export function logStoreFailure(
  events: { failed: string; unreachable: string },
  action: string,
  error: unknown,
): void {
  const code = pgErrorCode(error);
  const reason = errorMessage(error);
  if (code) console.error(events.failed, { action, code, error: reason });
  else console.warn(events.unreachable, { action, error: reason });
}
