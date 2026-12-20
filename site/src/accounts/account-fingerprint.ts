import "server-only";
import { createHmac } from "node:crypto";

const LENGTH = 16;

/** A tag for the signed-in account that the browser can compare between the header and the list
 * actions' answers. Keyed with the server's secret, so it can't be worked out from the owner id,
 * nor the id from it; never the id itself. */
export function accountFingerprint(owner: string, secret: string): string {
  // The prefix keeps this tag apart from anything else ever keyed with the same secret.
  return createHmac("sha256", secret)
    .update(`list-account:${owner}`)
    .digest("base64url")
    .slice(0, LENGTH);
}

/** The fingerprint of `owner` with this server's `AUTH_SECRET`, which accounts need to be on. */
export const ownerFingerprint = (owner: string) =>
  accountFingerprint(owner, process.env.AUTH_SECRET ?? "");
