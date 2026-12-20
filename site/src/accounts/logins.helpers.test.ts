import { describe, expect, it } from "vitest";
import {
  connectionSecrets,
  type LoginUrls,
  loginPasswords,
  redacted,
} from "@/accounts/logins.helpers";

const migratorPassword = "a".repeat(40);
const sitePassword = "b".repeat(40);
const urls: LoginUrls = {
  admin:
    "postgresql://neondb_owner:owner-secret@ep-x.eu-central-1.aws.neon.tech/neondb?sslmode=require",
  migrator: `postgresql://skywatch_migrator:${migratorPassword}@ep-x.eu-central-1.aws.neon.tech/neondb?sslmode=require`,
  site: `postgresql://skywatch_site:${sitePassword}@ep-x-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require`,
};

describe("loginPasswords", () => {
  it("takes each login's password, the site's through Neon's pooled host", () => {
    expect(loginPasswords(urls)).toEqual({ migrator: migratorPassword, site: sitePassword });
  });

  it("decodes a percent-encoded password", () => {
    const encoded = `${"c".repeat(20)}%2F%40`;
    const site = `postgres://skywatch_site:${encoded}@ep-x.eu-central-1.aws.neon.tech/neondb`;
    expect(loginPasswords({ ...urls, site })).toMatchObject({ site: `${"c".repeat(20)}/@` });
  });

  it("names the first variable missing", () => {
    expect(loginPasswords({ ...urls, admin: undefined })).toEqual({
      problem: "missing",
      variable: "DATABASE_ADMIN_URL",
    });
    expect(loginPasswords({ ...urls, site: "" })).toEqual({
      problem: "missing",
      variable: "DATABASE_URL",
    });
  });

  it("refuses an address it can't read, without echoing it", () => {
    for (const migrator of ["not a url secret", "https://skywatch_migrator:x@host/db"]) {
      const answer = loginPasswords({ ...urls, migrator });
      expect(answer).toEqual({ problem: "unreadable", variable: "MIGRATE_DATABASE_URL" });
      expect(JSON.stringify(answer)).not.toContain("secret");
    }
  });

  it("refuses a login under another name", () => {
    const site = urls.site?.replace("skywatch_site", "neondb_owner");
    expect(loginPasswords({ ...urls, site })).toEqual({
      problem: "wrongUser",
      variable: "DATABASE_URL",
      expected: "skywatch_site",
    });
  });

  it("refuses a short password, and the same one for both logins", () => {
    const short = urls.migrator?.replace(migratorPassword, "short");
    expect(loginPasswords({ ...urls, migrator: short })).toEqual({
      problem: "shortPassword",
      variable: "MIGRATE_DATABASE_URL",
    });
    const same = urls.site?.replace(sitePassword, migratorPassword);
    expect(loginPasswords({ ...urls, site: same })).toEqual({ problem: "samePassword" });
  });

  it("refuses an admin address that uses one of the logins", () => {
    const admin = urls.migrator;
    expect(loginPasswords({ ...urls, admin })).toEqual({ problem: "adminIsLogin" });
  });

  it("refuses a login on another server, port or database than the admin's", () => {
    for (const site of [
      urls.site?.replace("ep-x-pooler", "ep-y-pooler"),
      urls.site?.replace(".tech/", ".tech:6543/"),
      urls.site?.replace("/neondb", "/other"),
    ]) {
      expect(loginPasswords({ ...urls, site })).toEqual({
        problem: "otherDatabase",
        variable: "DATABASE_URL",
      });
    }
  });
});

describe("connectionSecrets", () => {
  it("names the whole address and its password, encoded and decoded, longest first", () => {
    const url = "postgresql://skywatch_migrator:pass%2Fword@ep-x.neon.tech/neondb";
    expect(connectionSecrets(url)).toEqual([url, "pass%2Fword", "pass/word"]);
  });

  it("names an unparsable address whole, and skips a missing password", () => {
    expect(connectionSecrets("not a url secret")).toEqual(["not a url secret"]);
    const url = "postgresql://skywatch_migrator@ep-x.neon.tech/neondb";
    expect(connectionSecrets(url)).toEqual([url]);
  });
});

describe("redacted", () => {
  it("replaces every secret, the address before the password inside it", () => {
    const url = "postgresql://neondb_owner:owner-secret@ep-x.neon.tech/neondb";
    const message = `connect to ${url} failed; owner-secret refused`;
    expect(redacted(message, ["owner-secret", url, ""])).toBe(
      "connect to [redacted] failed; [redacted] refused",
    );
  });
});
