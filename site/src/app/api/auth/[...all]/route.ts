import { connection } from "next/server";
import { siteAuth } from "@/accounts/auth";
import { answer } from "@/accounts/create-auth";

// Without the account variables the site has no sign-in, so its endpoints don't exist either.
// Read at request time, so a build never answers with its own variables.
async function handle(request: Request): Promise<Response> {
  await connection();
  const auth = siteAuth();
  return auth ? answer(auth, request) : new Response(null, { status: 404 });
}

export { handle as GET, handle as POST };
