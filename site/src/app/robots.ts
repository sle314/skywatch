import type { MetadataRoute } from "next";
import { metadataBase } from "@/shared/site-url";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    // A sitemap must be named by its full address, so it's left out until SITE_URL is set.
    sitemap: metadataBase && new URL("/sitemap.xml", metadataBase).href,
  };
}
