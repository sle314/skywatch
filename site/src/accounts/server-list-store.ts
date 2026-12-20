import "server-only";
import { accountsEnabled } from "@/accounts/auth.helpers";
import type { ListStore } from "@/accounts/list-store";
import { neonListStore } from "@/accounts/neon-list-store";

let store: ListStore | null = null;

/** The account lists' store, or null when accounts are off. */
export function serverListStore(): ListStore | null {
  if (!accountsEnabled(process.env)) return null;
  store ??= neonListStore({ DATABASE_URL: process.env.DATABASE_URL });
  return store;
}
