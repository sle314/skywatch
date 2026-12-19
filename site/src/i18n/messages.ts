import error from "../../messages/en/error.json";
import rest from "../../messages/en.json";

/**
 * Every interface text. The `error` namespace has its own file so the root error page, which
 * loads on every page, can import it without sending every other namespace to the browser.
 */
export const messages = { ...rest, error };

export type Messages = typeof messages;
