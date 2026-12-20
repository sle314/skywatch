import { connection, type NextRequest } from "next/server";
import { handlers } from "@/accounts/auth";
import { accountsEnabled } from "@/accounts/auth.helpers";

// Without the account variables the site has no sign-in, so its endpoints don't exist either.
// Read at request time, so a build never answers with its own variables.
async function handle(request: NextRequest, handler: (request: NextRequest) => Promise<Response>) {
  await connection();
  return accountsEnabled(process.env) ? handler(request) : new Response(null, { status: 404 });
}

export const GET = (request: NextRequest) => handle(request, handlers.GET);
export const POST = (request: NextRequest) => handle(request, handlers.POST);
