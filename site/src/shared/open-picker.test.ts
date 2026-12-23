import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openPicker, type PickerField, SHUT_GRACE_MS, watchPicker } from "@/shared/open-picker";

const FRAME_MS = 16;

/** A page holding one field, whose presses reach the listeners the field's watch adds. */
function fakePage() {
  const presses = new Set<(event: Event) => void>();
  const page = {
    activeElement: null as unknown,
    windowFocused: true,
    hasFocus: () => page.windowFocused,
    timeline: {
      get currentTime() {
        return Date.now();
      },
    },
    addEventListener: (_type: string, listener: (event: Event) => void) => presses.add(listener),
    removeEventListener: (_type: string, listener: (event: Event) => void) =>
      presses.delete(listener),
    /** A press anywhere on the page, the field's label included. */
    press: () => {
      for (const listener of presses) listener({ timeStamp: Date.now() } as Event);
    },
    get listening() {
      return presses.size;
    },
  };
  return page;
}

/** A field whose picker opens when asked and stays open until `state.open` is set false; its
 * browser can't tell whether it is open when `open` is `"unknown"`. */
function fakeField(
  options: { open?: boolean | "unknown"; showPicker?: "opens" | "refuses" | "missing" } = {},
) {
  const page = fakePage();
  const state = { open: options.open ?? false };
  const showPicker = vi.fn(() => {
    if (options.showPicker === "refuses") throw new DOMException("no click", "NotAllowedError");
    if (state.open !== "unknown") state.open = true;
  });
  const field = {
    state,
    page,
    showPicker: options.showPicker === "missing" ? undefined : showPicker,
    asked: showPicker,
    ownerDocument: page as unknown as PickerField["ownerDocument"],
    matches: () => {
      if (state.open === "unknown")
        throw new DOMException("':open' is not a valid selector", "SyntaxError");
      return state.open;
    },
    focus: () => {
      page.activeElement = field;
      watchPicker(field);
    },
    blur: () => {
      page.activeElement = null;
    },
    /** A click with its press on the field: the press focuses it first, so it isn't seen. */
    click: () => {
      if (page.activeElement === field) page.press();
      else field.focus();
      openPicker(field, Date.now());
      vi.advanceTimersByTime(1);
    },
  };
  return field;
}

describe("openPicker", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Hands the callback a time far off, as a test's fake clock may: the frame's time comes from
    // the page's timeline instead.
    vi.stubGlobal("requestAnimationFrame", (look: (now: number) => void) =>
      setTimeout(() => look(-1e9), FRAME_MS),
    );
    vi.stubGlobal("CSS", { supports: (condition: string) => condition === "selector(:open)" });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("opens the field's picker once, after the click's own handling", () => {
    const field = fakeField();
    openPicker(field, Date.now());
    expect(field.asked).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(field.asked).toHaveBeenCalledOnce();
  });

  it("leaves alone a picker the click opened itself", () => {
    const field = fakeField({ open: true });
    field.click();
    expect(field.asked).not.toHaveBeenCalled();
  });

  it("asks for the picker, watching nothing, where the browser can't tell whether it is open", () => {
    vi.stubGlobal("CSS", { supports: () => false });
    const field = fakeField({ open: "unknown" });
    field.click();
    expect(field.page.listening).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    field.click();
    expect(field.asked).toHaveBeenCalledTimes(2);
  });

  it("does nothing where the browser has no picker to open", () => {
    openPicker(fakeField({ showPicker: "missing" }), Date.now());
    expect(vi.getTimerCount()).toBe(0);
  });

  it("never breaks the click when the picker is refused", () => {
    for (const refusal of [
      new DOMException("no click", "NotAllowedError"),
      new DOMException("read-only", "InvalidStateError"),
      new TypeError("odd host"),
    ]) {
      const showPicker = vi.fn(() => {
        throw refusal;
      });
      const field = { ...fakeField(), showPicker };
      openPicker(field, Date.now());
      expect(() => vi.advanceTimersByTime(1)).not.toThrow();
      expect(showPicker).toHaveBeenCalledOnce();
    }
  });

  describe("a click on the field while its picker is open", () => {
    it("shuts it, though the browser shut it before the press reached the page", () => {
      const field = fakeField();
      field.click();
      vi.advanceTimersByTime(300);
      // Chromium shuts the picker first, so the press already finds it shut.
      field.state.open = false;
      field.click();
      expect(field.asked).toHaveBeenCalledOnce();
    });

    it("shuts it however long the press is held", () => {
      const field = fakeField();
      field.click();
      vi.advanceTimersByTime(300);
      field.state.open = false;
      field.page.press();
      vi.advanceTimersByTime(SHUT_GRACE_MS * 4);
      openPicker(field, Date.now());
      vi.advanceTimersByTime(1);
      expect(field.asked).toHaveBeenCalledOnce();
    });

    it("shuts one opened from the keyboard", () => {
      const field = fakeField();
      field.focus();
      vi.advanceTimersByTime(300);
      // Alt+Down: the browser opens it with no click.
      field.state.open = true;
      vi.advanceTimersByTime(300);
      field.state.open = false;
      field.click();
      expect(field.asked).not.toHaveBeenCalled();
    });

    it("opens it on the next click after the one that shut it", () => {
      const field = fakeField();
      field.click();
      vi.advanceTimersByTime(300);
      field.state.open = false;
      field.click();
      vi.advanceTimersByTime(SHUT_GRACE_MS + FRAME_MS);
      field.click();
      expect(field.asked).toHaveBeenCalledTimes(2);
    });
  });

  it("opens it again once the picker shut on its own, as on Escape or a chosen date", () => {
    const field = fakeField();
    field.click();
    vi.advanceTimersByTime(300);
    field.state.open = false;
    vi.advanceTimersByTime(SHUT_GRACE_MS + FRAME_MS);
    field.click();
    expect(field.asked).toHaveBeenCalledTimes(2);
  });

  it("opens it on a click from its label, with no press on the field", () => {
    const field = fakeField();
    field.focus();
    vi.advanceTimersByTime(300);
    openPicker(field, Date.now());
    vi.advanceTimersByTime(1);
    expect(field.asked).toHaveBeenCalledOnce();
  });

  it("opens it on a click after a press that shut it but never became a click", () => {
    const field = fakeField();
    field.click();
    vi.advanceTimersByTime(300);
    // Pressed on the field and dragged off: the picker shut, and no click followed.
    field.state.open = false;
    field.page.press();
    vi.advanceTimersByTime(300);
    field.page.press();
    openPicker(field, Date.now());
    vi.advanceTimersByTime(1);
    expect(field.asked).toHaveBeenCalledTimes(2);
  });

  it("first looks a frame after the picker is asked for, so a slow `:open` still counts", () => {
    const field = fakeField();
    field.asked.mockImplementation(() => {
      setTimeout(() => {
        field.state.open = true;
      }, 5);
    });
    field.page.activeElement = field;
    openPicker(field, Date.now());
    vi.advanceTimersByTime(300);
    field.state.open = false;
    field.click();
    expect(field.asked).toHaveBeenCalledOnce();
  });

  it("stops watching once the field loses focus", () => {
    const field = fakeField();
    field.focus();
    watchPicker(field);
    expect(field.page.listening).toBe(1);
    field.blur();
    vi.advanceTimersByTime(FRAME_MS);
    expect(field.page.listening).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops watching once the window loses focus, and starts again with the field's focus", () => {
    const field = fakeField();
    field.focus();
    field.page.windowFocused = false;
    vi.advanceTimersByTime(FRAME_MS);
    expect(field.page.listening).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    // The browser focuses the field again as the window comes back.
    field.page.windowFocused = true;
    field.focus();
    expect(field.page.listening).toBe(1);
  });
});
