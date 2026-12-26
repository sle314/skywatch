import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const siteSource = here("../src");

const HOOK_IN_STYLE = "Hooks go in the component's use-<name>.ts";
const DIRECTIVE_IN_STYLE = "Keep use client on the component, not its style file";
const LOADING_IN_STYLE = "Load data in the component, not its style file";
const CLASS_NAME_PROP = "Style components take variant props, not className";
const PX_TEXT = "Size text in rem so it follows the browser's font setting";
const HOOK_IN_COMPONENT = "Move state and effects into use-<name>.ts";
const STYLING_IN_COMPONENT = "Classes and styles go in <name>.style.tsx";
const INTERFACE_TEXT = "Put interface text in messages/en.json";

const reported: Record<string, [message: string, source: string]> = {
  "src/hook.style.tsx": [
    HOOK_IN_STYLE,
    `
    import { useState } from "react";
    export function Row() { const [open] = useState(false); return <div hidden={open} />; }`,
  ],
  "src/react-hook.style.tsx": [
    HOOK_IN_STYLE,
    `
    import React from "react";
    export function Row() { React.useEffect(() => {}, []); return <div />; }`,
  ],
  "src/directive.style.tsx": [
    DIRECTIVE_IN_STYLE,
    `
    "use client";
    export function Row() { return <div />; }`,
  ],
  "src/async.style.tsx": [
    LOADING_IN_STYLE,
    `
    export const Row = async () => <div />;`,
  ],
  "src/db.style.tsx": [
    LOADING_IN_STYLE,
    `
    import { db } from "@/db";
    export function Row() { return <div>{String(db)}</div>; }`,
  ],
  "src/class-name-member.style.tsx": [
    CLASS_NAME_PROP,
    `
    import type { ReactNode } from "react";
    type RowProps = { className?: string; children: ReactNode };
    export function Row(props: RowProps) { return <div>{props.children}</div>; }`,
  ],
  "src/class-name-destructured.style.tsx": [
    CLASS_NAME_PROP,
    `
    import type { ComponentProps } from "react";
    export function Row({ className, ...rest }: ComponentProps<"div">) { return <div {...rest} />; }`,
  ],
  "src/px-text.style.tsx": [
    PX_TEXT,
    `
    import { cn } from "@/shared/utils";
    export function Caption({ wide }: { wide: boolean }) { return <span className={cn("text-xs", wide && "@md:text-[10px]")} />; }`,
  ],
  "src/px-clamp.style.tsx": [
    PX_TEXT,
    `
    export function Title({ children }: { children: string }) { return <h1 className="text-[clamp(1rem,12px,2rem)]">{children}</h1>; }`,
  ],
  "src/state.tsx": [
    HOOK_IN_COMPONENT,
    `
    import { useState } from "react";
    export function Panel() { const [open] = useState(false); return <div hidden={open} />; }`,
  ],
  "src/effect.tsx": [
    HOOK_IN_COMPONENT,
    `
    import React from "react";
    export function Panel() { React.useEffect(() => {}, []); return null; }`,
  ],
  "src/class-literal.tsx": [
    STYLING_IN_COMPONENT,
    `
    export function Panel() { return <div className="p-2" />; }`,
  ],
  "src/template-text.tsx": [
    INTERFACE_TEXT,
    `
    export function Panel({ n }: { n: number }) { return <p>{\`\${n} songs\`}</p>; }`,
  ],
  "src/expression-title.tsx": [
    INTERFACE_TEXT,
    `
    export function Panel() { return <button type="button" title={"Close"} />; }`,
  ],
  "src/inline-style.tsx": [
    STYLING_IN_COMPONENT,
    `
    export function Panel({ width }: { width: string }) { return <div style={{ width }} />; }`,
  ],
};

const allowed: Record<string, string> = {
  "src/variant.style.tsx": `
    import type { ReactNode } from "react";
    import { cn } from "@/shared/utils";
    export function Bar({ empty }: { empty: boolean }) { return <div className={cn("h-2", empty && "opacity-50")} />; }
    export function Label({ children }: { children: ReactNode }) { return <span className="text-sm">{children}</span>; }`,
  "src/allowed-hooks.tsx": `
    import { use, useId } from "react";
    import { useTranslations } from "next-intl";
    import { Button } from "@/shared/ui/button";
    import { useDrillRow } from "./use-drill-row";
    import { ScopeContext } from "./scope";
    export function Panel() {
      const t = useTranslations("stats");
      const id = useId();
      const scope = use(ScopeContext);
      const row = useDrillRow(scope);
      return <Button variant="outline" id={id} onClick={row.open}>{t("more")}</Button>;
    }`,
  "src/translated-key.tsx": `
    import { useTranslations } from "next-intl";
    export function Panel({ tab }: { tab: string }) { const t = useTranslations("tabs"); return <a aria-label={t(\`label.\${tab}\`)}>{t(\`name.\${tab}\`)}</a>; }`,
  "src/joined-text.tsx": `
    export function Panel({ a, b }: { a: string; b: string }) { return <p title={\`\${a} · \${b}\`}>{\`\${a} – \${b}\`}</p>; }`,
  "src/panel.test.tsx": `
    export function Fixture() { return <div className="p-2" />; }`,
};

// Every folder of the site but the shared/ui primitives, so leaving one out of the lint
// fails its case.
const siteFolders = readdirSync(siteSource, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => relative(siteSource, join(entry.parentPath, entry.name)))
  .filter((folder) => folder !== "shared/ui" && !folder.startsWith("shared/ui/"));

const inFolder = (folder: string) => `src/${folder}/styled-panel.tsx`;

const STYLED_PANEL = `
    export function Panel() { return <div className="p-2" />; }`;

type Override = { includes: string[]; plugins: string[] };

// The site's own files and overrides, so narrowing what they cover fails these cases too.
const siteLintConfig = () => {
  const config: { files: { includes: string[] }; plugins: string[]; overrides: Override[] } =
    JSON.parse(readFileSync(here("../biome.json"), "utf8"));
  return {
    files: { includes: config.files.includes },
    plugins: config.plugins.map((plugin) => here(`../${plugin}`)),
    overrides: config.overrides.map(({ includes, plugins }) => ({
      includes,
      plugins: plugins.map((plugin) => here(`../${plugin}`)),
    })),
  };
};

type Diagnostic = { category: string; message: string; location: { path: string } };

let directory: string;
let diagnostics: Diagnostic[];

const reportsFor = (path: string) =>
  diagnostics.filter((diagnostic) => diagnostic.location.path === path).map((d) => d.message);

beforeAll(() => {
  directory = mkdtempSync(join(tmpdir(), "lint-plugins-"));
  writeFileSync(join(directory, "biome.json"), JSON.stringify(siteLintConfig()));
  const sources: [path: string, source: string][] = [
    ...Object.entries(reported).map(([path, [, source]]): [string, string] => [path, source]),
    ...Object.entries(allowed),
    ...siteFolders.map((folder): [string, string] => [inFolder(folder), STYLED_PANEL]),
  ];
  for (const [path, source] of sources) {
    mkdirSync(dirname(join(directory, path)), { recursive: true });
    writeFileSync(join(directory, path), source);
  }
  // Plugins report only on files on disk: --stdin-file-path runs none of them.
  const biome = spawnSync(here("../node_modules/.bin/biome"), ["lint", "--reporter=json", "."], {
    cwd: directory,
    encoding: "utf8",
  });
  if (biome.error || !biome.stdout) {
    throw new Error(`Biome did not run: ${biome.error?.message ?? biome.stderr}`);
  }
  const report: { diagnostics: Diagnostic[] } = JSON.parse(biome.stdout);
  diagnostics = report.diagnostics.filter((diagnostic) => diagnostic.category === "plugin");
});

afterAll(() => {
  rmSync(directory, { recursive: true, force: true });
});

describe("site lint plugins", () => {
  it.each(Object.entries(reported))("report %s once", (path, [message]) => {
    expect(reportsFor(path)).toEqual([message]);
  });

  it.each(Object.keys(allowed))("leave %s alone", (path) => {
    expect(reportsFor(path)).toEqual([]);
  });

  it.each(siteFolders)("check components in src/%s", (folder) => {
    expect(reportsFor(inFolder(folder))).toEqual([STYLING_IN_COMPONENT]);
  });
});
