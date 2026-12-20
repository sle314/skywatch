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
