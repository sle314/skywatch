export const locale = "en";

/** Any translator that knows the given messages, so code that formats text never depends on
 * next-intl. */
export type Translate<Key extends string> = (
  key: Key,
  values?: Record<string, string | number>,
) => string;
