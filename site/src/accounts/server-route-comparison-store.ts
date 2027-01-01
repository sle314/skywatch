import "server-only";
import { serverStore } from "@/accounts/neon-db";
import { sqlRouteComparisonStore } from "@/accounts/neon-route-comparison-store";

/** The route comparisons' store, or null when accounts are off. */
export const serverRouteComparisonStore = serverStore(sqlRouteComparisonStore);
