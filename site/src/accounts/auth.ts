import "server-only";
import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { accountSession, accountToken, SESSION_SECONDS } from "@/accounts/auth.helpers";

// Auth.js reads AUTH_SECRET, AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET itself. No database adapter:
// the session lives in the encrypted cookie alone.
export const { handlers, auth, signIn } = NextAuth({
  // Without a scope Auth.js asks for `openid profile email`; the owner id is Google's `sub`, so
  // the email is never needed.
  providers: [Google({ authorization: { params: { scope: "openid profile" } } })],
  session: { strategy: "jwt", maxAge: SESSION_SECONDS },
  // Auth.js's own pages are unstyled: a failed or cancelled sign-in comes back to the start page
  // as `/?error=<code>`, and its sign-in and sign-out pages send the browser there too.
  pages: { signIn: "/", signOut: "/", error: "/" },
  callbacks: { jwt: accountToken, session: accountSession },
});
