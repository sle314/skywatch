import type { Metadata } from "next";

const siteUrl = process.env.SITE_URL;

/** The site's public address, which canonical links need; without it Next would fill in its own
 * host (localhost, or a preview deployment's). */
export const metadataBase = siteUrl ? new URL(siteUrl) : undefined;

/** Marks one of the several ids and slugs that reach a page as its address, once the site has one. */
export function canonical(path: string): Metadata["alternates"] {
  return metadataBase ? { canonical: path } : undefined;
}
