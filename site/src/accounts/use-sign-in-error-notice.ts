import { useSearchParams } from "next/navigation";
import { signInFailed, withoutSignInError } from "@/accounts/sign-in-error-notice.helpers";

/** Shown while the address carries Auth.js's `?error=`; dismissing drops it from the address, so
 * a reload doesn't bring the notice back. */
export function useSignInErrorNotice() {
  const shown = signInFailed(useSearchParams().get("error"));
  return {
    shown,
    dismiss: () => {
      window.history.replaceState(null, "", withoutSignInError(window.location.href));
    },
  };
}
