import { describe, expect, it } from "vitest";
import { accountMenuView } from "@/accounts/account-menu.helpers";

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
