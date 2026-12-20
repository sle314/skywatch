/** The `error` codes Auth.js sends back: those it names to the browser, and `Configuration`,
 * which stands for every other failure (`isClientError` in `@auth/core/errors`). */
const SIGN_IN_ERRORS: ReadonlySet<string> = new Set([
  "AccessDenied",
  "AccountNotLinked",
  "Configuration",
  "CredentialsSignin",
  "MissingCSRF",
  "OAuthAccountNotLinked",
  "OAuthCallbackError",
  "Verification",
  "WebAuthnVerificationError",
]);

/** Whether the address's `error` is a failed or cancelled sign-in Auth.js sent back. */
export function signInFailed(error: string | null): boolean {
  return error !== null && SIGN_IN_ERRORS.has(error);
}

/** The address without its `error`, the rest of its query and its hash kept. */
export function withoutSignInError(href: string): string {
  const url = new URL(href);
  url.searchParams.delete("error");
  return `${url.pathname}${url.search}${url.hash}`;
}
