import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const source = fileURLToPath(new URL("..", import.meta.url));

const clientFiles = readdirSync(source, { recursive: true, encoding: "utf8" })
  .filter((path) => path.endsWith(".tsx"))
  .map((path) => readFileSync(join(source, path), "utf8"))
  .filter((code) => /^\s*["']use client["']/.test(code));

describe("client messages", () => {
  it("never import all the messages, which would send every namespace", () => {
    expect(clientFiles.length).toBeGreaterThan(0);
    const importingAll = clientFiles.filter((code) =>
      /messages\/en\.json["']|@\/i18n\/messages["']/.test(code),
    );
    expect(importingAll).toEqual([]);
  });
});
