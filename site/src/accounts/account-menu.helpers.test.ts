import { describe, expect, it } from "vitest";
import { accountMenuView } from "@/accounts/account-menu.helpers";

const t = (key: string) => `[${key}]`;

describe("accountMenuView", () => {
  it("shows nothing with accounts off", () => {
    expect(accountMenuView({ enabled: false }, t)).toEqual({ shown: false });
  });

  it("offers sign-in when signed out", () => {
    expect(accountMenuView({ enabled: true, user: null }, t)).toEqual({ shown: true, user: null });
  });

  it("shows the signed-in person", () => {
    const user = { id: "google:1", name: "Ana", image: "https://lh3.example/a.png" };
    expect(accountMenuView({ enabled: true, user }, t)).toEqual({
      shown: true,
      user: { name: "Ana", image: "https://lh3.example/a.png" },
    });
  });

  it("names a person without a name", () => {
    const user = { id: "google:1", name: null, image: null };
    expect(accountMenuView({ enabled: true, user }, t)).toEqual({
      shown: true,
      user: { name: "[signedIn]", image: null },
    });
  });
});
