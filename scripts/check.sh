#!/usr/bin/env bash
# Runs every check CI runs, locally: `scripts/check.sh [site|hooks|semgrep] [--quick]` (all by
# default).
# --quick leaves out the build and browser tests, the slow part.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
part=all
quick=""
for arg in "$@"; do
  case "$arg" in
    site | hooks | semgrep) part="$arg" ;;
    --quick) quick=--quick ;;
    *) echo "Unknown argument: $arg (site, hooks, semgrep, --quick)" >&2; exit 2 ;;
  esac
done

step() { printf '\n\033[1m== %s\033[0m\n' "$*"; }

if [[ "$part" == all || "$part" == site ]]; then
  cd "$root/site"
  step "site: install"; pnpm install --frozen-lockfile
  step "site: lint";    pnpm exec biome ci
  step "site: types";   pnpm typecheck
  step "site: tests";   pnpm test
  if [[ "$quick" != --quick ]]; then
    step "site: build";         pnpm build
    step "site: traces";        "$root/scripts/check-traces.sh"
    step "site: browser tests"; pnpm e2e
  fi
fi

if [[ "$part" == all || "$part" == hooks ]]; then
  # The lint hook's tests run Biome from site/node_modules.
  step "hooks: install"; (cd "$root/site" && pnpm install --frozen-lockfile)
  step "hooks: tests";   (cd "$root" && python3 -m unittest discover -s .claude/hooks/tests)
fi

if [[ "$part" == all || "$part" == semgrep ]]; then
  step "Semgrep"; "$root/scripts/semgrep.sh"
fi

step "All checks passed"
