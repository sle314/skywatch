import "server-only";
import { serverStore } from "@/accounts/neon-db";
import { sqlListStore } from "@/accounts/neon-list-store";

/** The account lists' store, or null when accounts are off. */
export const serverListStore = serverStore(sqlListStore);
