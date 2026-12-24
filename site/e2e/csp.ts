import { type BrowserContext, test as base, expect } from "@playwright/test";

const BINDING = "__recordCspViolation";

/** Records into `violations` every content security policy violation on any page of `context`,
 * including pages opened later. The browser's own event is the same in every browser, unlike its
 * console text, and the binding outlives navigations. */
export async function watchCspViolations(context: BrowserContext, violations: string[]) {
  await context.exposeBinding(BINDING, (_source, violation: string) => {
    violations.push(violation);
  });
  await context.addInitScript((binding) => {
    document.addEventListener("securitypolicyviolation", (event) => {
      const record = (window as unknown as Record<string, (violation: string) => void>)[binding];
      record?.(`${event.effectiveDirective} ${event.blockedURI}`);
    });
  }, BINDING);
}

/** Waits until every open page of `context` has reported the violations its last action caused:
 * the browser fires the event in a later task, and the report reaches the test asynchronously.
 * A message channel queues a task even under a test's paused fake clock, which setTimeout won't. */
export async function flushCspViolations(context: BrowserContext) {
  const openPages = context.pages().filter((page) => !page.isClosed());
  await Promise.all(openPages.map((page) => page.evaluate(nextTask)));
}

function nextTask() {
  return new Promise<void>((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => resolve();
    channel.port2.postMessage(null);
  });
}

/** Playwright's `test`, failing any test whose pages break the content security policy. */
export const test = base.extend<{ cspViolations: string[] }>({
  cspViolations: [
    async ({ context }, use) => {
      const violations: string[] = [];
      await watchCspViolations(context, violations);
      await use(violations);
      await flushCspViolations(context);
      expect(violations, "content security policy violations").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
