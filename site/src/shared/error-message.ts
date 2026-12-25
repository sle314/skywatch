/** The text to log for a caught value, which need not be an `Error`. */
export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);
