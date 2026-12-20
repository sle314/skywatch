"use server";

import { redirect, unstable_rethrow } from "next/navigation";
import { signIn } from "@/accounts/auth";
import { accountsEnabled } from "@/accounts/auth.helpers";

/** Sends the browser to Google, then back to the page the form was sent from (its Referer). */
export async function signInWithGoogle(): Promise<void> {
  if (!accountsEnabled(process.env)) return;
  try {
    await signIn("google");
  } catch (error) {
    // Success ends in Next's redirect, thrown; anything else would take the page to the error
    // boundary, so it lands on the start page's sign-in notice instead.
    unstable_rethrow(error);
    console.warn("sign_in_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    redirect("/?error=Configuration");
  }
}
