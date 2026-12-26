import type { MetadataRoute } from "next";
import { metadataBase } from "@/shared/site-url";

const PAGES = ["/", "/compare", "/city", "/lists", "/privacy"];

/** Empty until SITE_URL is set: a sitemap lists full addresses, and guessing the host would
 * send crawlers to a preview deployment's. */
export default function sitemap(): MetadataRoute.Sitemap {
  return metadataBase ? PAGES.map((path) => ({ url: new URL(path, metadataBase).href })) : [];
}
