import { errorMessage } from "@/shared/error-message";
import { parseJson } from "@/shared/json";
import type { KeyStorage } from "@/shared/page-storage";

export interface StoredValueOptions<T> {
  key: string;
  isValue: (value: unknown) => value is T;
  /** Reads the stored text; JSON unless the value is kept some other way. */
  parse?: (text: string) => unknown;
  /** The text stored for a value; JSON unless the value is kept some other way. */
  format?: (value: T) => string;
  /** The event names logged when storage refuses a read or a write. */
  logEvents: { readFailed: string; saveFailed: string };
}

/** One value kept under `key`, read only when `isValue` accepts it. Neither call throws: storage
 * refusing is logged under `logEvents`, so a caller only loses what it couldn't keep. */
export function storedValue<T>({
  key,
  isValue,
  parse = parseJson,
  format = JSON.stringify,
  logEvents,
}: StoredValueOptions<T>) {
  return {
    /** The value kept, or null for none. One this version can't read is dropped rather than
     * warned about on every read. */
    load(storage: KeyStorage | null): T | null {
      if (!storage) return null;
      try {
        const text = storage.getItem(key);
        if (text === null) return null;
        const value = parse(text);
        if (isValue(value)) return value;
        console.warn("stored_value_unreadable", { key });
        storage.removeItem(key);
        return null;
      } catch (error) {
        console.warn(logEvents.readFailed, { error: errorMessage(error) });
        return null;
      }
    },
    /** Keeps `value`, or forgets the kept one for null; false when storage refused. */
    save(storage: KeyStorage | null, value: T | null): boolean {
      if (!storage) return false;
      try {
        if (value === null) storage.removeItem(key);
        else storage.setItem(key, format(value));
        return true;
      } catch (error) {
        console.warn(logEvents.saveFailed, { error: errorMessage(error) });
        return false;
      }
    },
  };
}

/** `parse` and `format` for a value kept as its own text. */
export const asText = { parse: (text: string) => text, format: (text: string) => text };
