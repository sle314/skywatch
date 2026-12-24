import { type BrowserContext, test as base, expect, type Page } from "@playwright/test";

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
 * A message channel queues a task even under a test's paused fake clock, which setTimeout won't.
 * Best-effort: a violation the browser reports more than a task later can slip past. */
export async function flushCspViolations(context: BrowserContext) {
  await flushPages(context.pages());
}

/** Closes a page or context a test opened, once its violations are in: closed, it reports none. */
export async function flushAndClose(target: Page | BrowserContext) {
  await flushPages("pages" in target ? target.pages() : [target]);
  await target.close();
}

async function flushPages(pages: Page[]) {
  const results = await Promise.allSettled(pages.map((page) => flushPage(page)));
  const failure = results.find((result) => result.status === "rejected");
  if (failure) throw failure.reason;
}

// A page navigating meanwhile (an aborted redirect, a reload) loses the script mid-flush; its next
// document is retried once.
async function flushPage(page: Page, retries = 1): Promise<void> {
  try {
    await page.waitForLoadState();
    await page.evaluate(nextTask);
  } catch (error) {
    if (page.isClosed()) return;
    if (retries === 0 || !isPageGone(error)) throw error;
    await flushPage(page, retries - 1);
  }
}

function isPageGone(error: unknown) {
  return (
    error instanceof Error && /Execution context was destroyed|has been closed/.test(error.message)
  );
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
      try {
        await flushCspViolations(context);
      } finally {
        expect(violations, "content security policy violations").toEqual([]);
      }
    },
    { auto: true },
  ],
});

export { expect };
