import type { Locator, Page } from "@playwright/test";
import { expect } from "./csp";

/** As a browser set to a 40 px font, the largest Chrome offers. */
export async function useLargeFont(page: Page) {
  await page.addStyleTag({ content: "html { font-size: 40px !important; }" });
}

/** Checks nothing scrolls sideways, page or panel, and nothing in `cards` reaches past its card,
 * is cut short or breaks a word over two lines; what a card scrolls on purpose, such as a wide
 * graph, is left out. */
export async function expectFitsCards(page: Page, cards: Locator) {
  await expect(cards.first()).toBeVisible();
  const width = page.viewportSize()?.width;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  const panelsScrolling = await cards.first().evaluate((card) => {
    const describe = (each: Element) =>
      [
        each.tagName,
        each.getAttribute("role"),
        `"${each.textContent?.trim().slice(0, 30)}"`,
        each.getAttribute("class")?.slice(0, 60),
      ]
        .filter(Boolean)
        .join(" ");
    const scrolling = [];
    for (let each = card.parentElement; each; each = each.parentElement) {
      if (each.scrollWidth > each.clientWidth && getComputedStyle(each).overflowX !== "visible") {
        const edge = each.getBoundingClientRect().left + each.clientLeft + each.clientWidth;
        const past = [...each.querySelectorAll("*")].filter(
          (inner) => inner.getBoundingClientRect().right > edge + 0.5,
        );
        const innermost =
          past.find((inner) => !past.some((other) => inner.contains(other) && other !== inner)) ??
          each;
        scrolling.push(
          `${describe(each)}: scrolls ${each.scrollWidth - each.clientWidth}px, as ${describe(innermost)} ends ${(innermost.getBoundingClientRect().right - edge).toFixed(1)}px past its edge`,
        );
      }
    }
    return scrolling;
  });
  expect(panelsScrolling).toEqual([]);
  const overflowing = await cards.evaluateAll((all) =>
    all.flatMap((card) => {
      const box = card.getBoundingClientRect();
      const scrolledInCard = (each: Element) => {
        for (let up = each.parentElement; up && up !== card; up = up.parentElement) {
          if (["auto", "scroll"].includes(getComputedStyle(up).overflowX)) return true;
        }
        return false;
      };
      return [...card.querySelectorAll("*")]
        .filter(
          (each) => !each.closest(".sr-only, input[aria-hidden=true]") && !scrolledInCard(each),
        )
        .filter((each) => {
          const own = each.getBoundingClientRect();
          return own.width > 0 && (own.right > box.right + 1.5 || own.left < box.left - 1.5);
        })
        .map(
          (each) =>
            each.textContent?.trim().slice(0, 40) ||
            `${each.tagName} ${each.getAttribute("class")}`,
        );
    }),
  );
  expect(overflowing).toEqual([]);

  const cutOrBroken = await cards.evaluateAll((all) =>
    all.flatMap((card) => {
      const cut = [...card.querySelectorAll("*")]
        .filter(
          (each) =>
            each.children.length === 0 && !each.closest(".sr-only, input[aria-hidden=true]"),
        )
        .filter((each) => each.textContent?.trim() && each.scrollWidth > each.clientWidth + 1)
        .map((each) => `cut: ${each.textContent?.trim()}`);
      const broken: string[] = [];
      const texts = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
      for (let node = texts.nextNode(); node; node = texts.nextNode()) {
        if (node.parentElement?.closest(".sr-only, input[aria-hidden=true]")) continue;
        // A line may end after a hyphen, as in "Non-stop", without breaking a word.
        for (const word of (node.textContent ?? "").matchAll(/[^\s-]+/g)) {
          const range = document.createRange();
          range.setStart(node, word.index);
          range.setEnd(node, word.index + word[0].length);
          const tops = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)));
          if (tops.size > 1) broken.push(`broken: ${word[0]}`);
        }
      }
      return [...cut, ...broken];
    }),
  );
  expect(cutOrBroken).toEqual([]);
}
