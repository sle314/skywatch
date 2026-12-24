import { test as base, expect } from "@playwright/test";

const BINDING = "__recordCspViolation";

/** Playwright's `test`, failing any test whose pages break the content security policy. The
 * browser's own event is the same in every browser, unlike its console text, and the binding
 * outlives navigations. */
export const test = base.extend<{ cspViolations: string[] }>({
  cspViolations: [
    async ({ page }, use) => {
      const violations: string[] = [];
      await page.exposeBinding(BINDING, (_source, violation: string) => {
        violations.push(violation);
      });
      await page.addInitScript((binding) => {
        document.addEventListener("securitypolicyviolation", (event) => {
          const record = (window as unknown as Record<string, (violation: string) => void>)[
            binding
          ];
          record?.(`${event.effectiveDirective} ${event.blockedURI}`);
        });
      }, BINDING);
      await use(violations);
      expect(violations, "content security policy violations").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
