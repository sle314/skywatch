/** Reads the site's public address, which absolute links in page metadata need; without it Next
 * would fill in its own host (localhost, or a preview deployment's). */
export function siteAddress(
  value: string | undefined,
  invalidEvent = "site_url_invalid",
): URL | undefined {
  if (!value) return undefined;
  const url = URL.parse(value);
  if (url?.protocol === "http:" || url?.protocol === "https:") return url;
  console.warn(invalidEvent, { value });
  return undefined;
}

export const metadataBase = siteAddress(process.env.SITE_URL);
