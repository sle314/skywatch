import { useEffect } from "react";

/** Logs the error that brought up the error page, as nothing else reports it in production. */
export function useErrorPage(error: Error & { digest?: string }) {
  useEffect(() => {
    console.error("page_render_failed", { message: error.message, digest: error.digest });
  }, [error]);
}
