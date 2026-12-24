import "server-only";
import { accountsEnabled } from "@/accounts/auth.helpers";
import { neonRouteDraftStore } from "@/accounts/neon-route-draft-store";
import type { RouteDraftStore } from "@/accounts/route-draft-store";

let store: RouteDraftStore | null = null;

/** The route drafts' store, or null when accounts are off. */
export function serverRouteDraftStore(): RouteDraftStore | null {
  if (!accountsEnabled(process.env)) return null;
  store ??= neonRouteDraftStore({ DATABASE_URL: process.env.DATABASE_URL });
  return store;
}
