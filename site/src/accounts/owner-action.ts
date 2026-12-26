import "server-only";
import { unstable_rethrow } from "next/navigation";
import { ownerFingerprint } from "@/accounts/account-fingerprint";
import { currentOwner } from "@/accounts/session";
import { errorMessage } from "@/shared/error-message";
import { rateLimiter } from "@/shared/rate-limiter";

// Not a "use server" file on purpose: nothing here may become a public endpoint.

/** Each owner's allowance of reads and of writes per window. */
export interface OwnerLimits {
  reads: number;
  writes: number;
  windowMs: number;
}

/** Which of an owner's allowances a call counts against. */
export type Allowance = "reads" | "writes";

/** The refusals every owner action can answer before or around its own work. */
export type OwnerRefusal = "unavailable" | "rateLimited";

/** The event names an action family logs under, so each keeps its own in the logs. */
export interface OwnerActionEvents {
  rateLimited: string;
  storeMissing: string;
  failed: string;
}

/** A read's expected account: it checks none, as the page compares the answer's itself. */
export const ANY_ACCOUNT = Symbol("any account");

export const SIGNED_OUT = { signedIn: false } as const;

/** The checks every account action shares, for one family of actions over one store: the owner
 * first, the page's account on a write, the store, a per-owner limit, and no thrown error. */
export function ownerActions<Store, Outcome, Answer>({
  store,
  limits,
  events,
  answer,
  refused,
}: {
  store: () => Store | null;
  limits: OwnerLimits;
  events: OwnerActionEvents;
  /** The answer for the account with fingerprint `account`, built field by field so nothing
   * else a store hands back reaches the browser. */
  answer: (account: string, outcome: Outcome) => Answer;
  refused: (error: OwnerRefusal) => Outcome;
}) {
  const limiters = {
    reads: rateLimiter({ limit: limits.reads, windowMs: limits.windowMs }),
    writes: rateLimiter({ limit: limits.writes, windowMs: limits.windowMs }),
  };

  /** Counts one call against the owner's `allowance`, logging when it is over. */
  function withinLimit(action: string, allowance: Allowance, owner: string): boolean {
    if (limiters[allowance].allow(owner, Date.now())) return true;
    console.warn(events.rateLimited, { action });
    return false;
  }

  /** Runs `run` for the signed-in owner within their `allowance`; signed out, nothing runs.
   * A write names the account its page shows (`expected`, the fingerprint the header gave it):
   * signed in as another since (in another tab), it is answered as signed out, nothing touched. */
  async function asOwner(
    action: string,
    allowance: Allowance,
    expected: unknown,
    run: (store: Store, owner: string) => Promise<Outcome>,
  ): Promise<Answer | typeof SIGNED_OUT> {
    const owner = await currentOwner();
    if (!owner) return SIGNED_OUT;
    const account = ownerFingerprint(owner);
    if (expected !== ANY_ACCOUNT && expected !== account) return SIGNED_OUT;
    const found = store();
    if (!found) {
      // `currentOwner` answers an owner only with every account variable set, the database's too.
      console.error(events.storeMissing, { action });
      return answer(account, refused("unavailable"));
    }
    if (!withinLimit(action, allowance, owner)) return answer(account, refused("rateLimited"));
    try {
      return answer(account, await run(found, owner));
    } catch (error) {
      unstable_rethrow(error);
      console.error(events.failed, {
        action,
        error: errorMessage(error),
      });
      return answer(account, refused("unavailable"));
    }
  }

  return { asOwner, withinLimit };
}
