/** A Storage kept in a Map, starting with `saved`, whose `items` a test can seed or read. */
export function memoryStorage(saved: Record<string, string> = {}) {
  const items = new Map(Object.entries(saved));
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

/** A Storage the browser refuses, as with storage blocked or full. */
export const refusingStorage = {
  getItem: (): string | null => {
    throw new DOMException("The operation is insecure.", "SecurityError");
  },
  setItem: (): void => {
    throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
  },
  removeItem: (): void => {
    throw new DOMException("The operation is insecure.", "SecurityError");
  },
};
