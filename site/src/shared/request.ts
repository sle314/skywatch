/** Whether a request comes from another site's page; requests from tools without the header
 * pass, as a browser always sends it. */
export function crossSite(headers: Headers): boolean {
  const site = headers.get("sec-fetch-site");
  return site !== null && site !== "same-origin" && site !== "none";
}

/** The client's address. Vercel sets both headers from the connection, overwriting what a
 * client sends; on a host without such a proxy a client can fake them and dodge the limit. */
export function clientIp(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return real || forwarded || "unknown";
}
