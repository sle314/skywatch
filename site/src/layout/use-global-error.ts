import { useEffect } from "react";
import { paintChosenTheme } from "@/layout/theme";
import { useErrorPage } from "@/layout/use-error-page";

export function useGlobalError(error: unknown) {
  useErrorPage(error);
  // Rendered on the client, the page replaces <html> without running its head script.
  useEffect(paintChosenTheme, []);
}
