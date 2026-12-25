import { describe, expect, it } from "vitest";
import { accountMenuView, signInUrls } from "@/accounts/account-menu.helpers";

const t = (key: string) => `[${key}]`;

describe("accountMenuView", () => {
  it("shows nothing with accounts off, still telling the browser no one is signed in", () => {
    expect(accountMenuView({ enabled: false }, t)).toEqual({ shown: false, account: null });
  });

  it("offers sign-in when signed out", () => {
    expect(accountMenuView({ enabled: true, user: null }, t)).toEqual({
      shown: true,
      account: null,
      user: null,
    });
  });

  it("shows the signed-in person, handing the browser their account's fingerprint only", () => {
    const user = {
      name: "Ana",
      image: "https://lh3.example/a.png",
      account: "fingerprint",
    };
    expect(accountMenuView({ enabled: true, user }, t)).toEqual({
      shown: true,
      account: "fingerprint",
      user: { name: "Ana", image: "https://lh3.example/a.png" },
    });
  });

  it("names a person without a name", () => {
    const user = { name: null, image: null, account: "fingerprint" };
    expect(accountMenuView({ enabled: true, user }, t)).toEqual({
      shown: true,
      account: "fingerprint",
      user: { name: "[signedIn]", image: null },
    });
  });
});

describe("signInUrls", () => {
  it.each([
    ["a bare page", "https://example.test/", "/", "/?signInFailed=1"],
    [
      "the page's query and hash",
      "https://example.test/compare?date=2026-12-21#top",
      "/compare?date=2026-12-21#top",
      "/compare?date=2026-12-21&signInFailed=1#top",
    ],
    [
      "an old failure's keys dropped",
      "https://example.test/?signInFailed=1&error=access_denied&error_description=x",
      "/",
      "/?signInFailed=1",
    ],
    [
      "the page with its trip",
      "https://example.test/?lang=hr&from=45.8,15.97,Zagreb&via=48.2,16.37,Vienna&to=38.72,-9.14,Lisbon&drive=8#top",
      "/?lang=hr&from=45.8%2C15.97%2CZagreb&via=48.2%2C16.37%2CVienna&to=38.72%2C-9.14%2CLisbon&drive=8#top",
      "/?lang=hr&from=45.8%2C15.97%2CZagreb&via=48.2%2C16.37%2CVienna&to=38.72%2C-9.14%2CLisbon&drive=8&signInFailed=1#top",
    ],
    [
      "the page without a trip too long for the cookie, which the tab keeps",
      `https://example.test/?lang=hr&from=45.8,15.97,Zagreb${"&via=48.2,16.37,Vienna".repeat(48)}&to=38.72,-9.14,Lisbon&depart=2026-12-20T10%3A00&spacing=25&route=1&drive=8&night=48.2,16.37,Vienna,1&leave=09%3A00#top`,
      "/?lang=hr#top",
      "/?lang=hr&signInFailed=1#top",
    ],
  ])(
    "comes back to %s, marked as failed when it doesn't work out",
    (_, href, callbackURL, errorCallbackURL) => {
      expect(signInUrls(href)).toEqual({ callbackURL, errorCallbackURL });
    },
  );
});
