# Skywatch

Weather for many cities side by side: the coming days at five times a day, from
[Open-Meteo](https://open-meteo.com/) (free, no API key). Cities and saved city lists stay in
the browser. `docs/product.md` says what it is for; `AGENTS.md` holds the rules for working on
it.

Built with Next.js 16, React 19, Tailwind 4, shadcn/ui on Base UI, next-intl, Biome, Vitest and
Playwright, checked in CI and deployed to Vercel from GitHub Actions.

## Run it

Requires Node 24 (`.node-version`), pnpm 12 (pinned in `site/package.json`; `corepack
enable` provides it), Docker (for Semgrep) and uv (for prek, the git hook runner).

```sh
cd site
pnpm install
pnpm dev            # http://localhost:3000
```

| Command | Does |
|---|---|
| `pnpm check` | Biome, TypeScript, Vitest |
| `pnpm build && pnpm e2e` | Playwright against a production build (Open-Meteo faked from `e2e/fixtures`) |
| `pnpm format` | Biome fixes |
| `scripts/check.sh` | everything CI runs (`--quick` skips build and e2e) |

After cloning, `uvx prek install` sets up the commit and push hooks.

## Deploy

A push to `main` runs the checks, then `.github/workflows/deploy.yml` builds on Vercel and
puts the build live, as long as `main` hasn't moved on meanwhile. Vercel's own Git builds are
off (`site/vercel.json`), so nothing unchecked deploys. Once:

1. `cd site && npx vercel link` (creates the Vercel project; set its root directory to `site`).
2. In GitHub, add an environment `production` with the secrets `VERCEL_TOKEN`,
   `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` (the last two are in `site/.vercel/project.json`).
