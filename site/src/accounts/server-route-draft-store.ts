import "server-only";
import { serverStore } from "@/accounts/neon-db";
import { sqlRouteDraftStore } from "@/accounts/neon-route-draft-store";

/** The route drafts' store, or null when accounts are off. */
export const serverRouteDraftStore = serverStore(sqlRouteDraftStore);
