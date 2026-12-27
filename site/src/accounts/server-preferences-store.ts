import "server-only";
import { serverStore } from "@/accounts/neon-db";
import { sqlPreferencesStore } from "@/accounts/neon-preferences-store";

/** The account preferences' store, or null when accounts are off. */
export const serverPreferencesStore = serverStore(sqlPreferencesStore);
