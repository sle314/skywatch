import { useEffect } from "react";
import { errorMessage } from "@/shared/error-message";

/** Logs what brought up the error page, as nothing else reports it in production. A value
 * thrown in the browser reaches the page as is, so it may not be an Error. */
export function useErrorPage(error: unknown) {
  useEffect(() => {
    const digest = error instanceof Error && "digest" in error ? error.digest : undefined;
    console.error("page_render_failed", { error: errorMessage(error), digest });
  }, [error]);
}
