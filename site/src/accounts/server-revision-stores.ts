import "server-only";
import { serverStore } from "@/accounts/neon-db";
import { sqlRevisionStore } from "@/accounts/neon-revision-store";
import { ROUTE_COMPARISON, ROUTE_DRAFT } from "@/accounts/revision-kinds";

/** The route drafts' store, or null when accounts are off. */
export const serverRouteDraftStore = serverStore((db) => sqlRevisionStore(db, ROUTE_DRAFT));

/** The compared trips' store, or null when accounts are off. */
export const serverRouteComparisonStore = serverStore((db) =>
  sqlRevisionStore(db, ROUTE_COMPARISON),
);
