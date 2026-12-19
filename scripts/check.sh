#!/usr/bin/env bash
# Runs every check CI runs, locally: `scripts/check.sh [site|semgrep] [--quick]` (all by default).
# --quick leaves out the build and browser tests, the slow part.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
part="${1:-all}"
quick="${2:-}"

case "$part" in
  all | site | semgrep) ;;
  *) echo "Unknown part: $part (site, semgrep, or nothing for all)" >&2; exit 2 ;;
esac
case "$quick" in
  "" | --quick) ;;
  *) echo "Unknown option: $quick (--quick or nothing)" >&2; exit 2 ;;
esac

step() { printf '\n\033[1m== %s\033[0m\n' "$*"; }

if [[ "$part" == all || "$part" == site ]]; then
  cd "$root/site"
  step "site: install"; pnpm install --frozen-lockfile
  step "site: lint";    pnpm exec biome ci
  step "site: types";   pnpm typecheck
  step "site: tests";   pnpm test
  if [[ "$quick" != --quick ]]; then
    step "site: build";         pnpm build
    step "site: browser tests"; pnpm e2e
  fi
fi

if [[ "$part" == all || "$part" == semgrep ]]; then
  step "Semgrep"; "$root/scripts/semgrep.sh"
fi

step "All checks passed"
