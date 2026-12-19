#!/usr/bin/env bash
# After `pnpm build`: the town list must ship with /api/towns, which reads it from disk, and stay
# out of /api/routes, which would otherwise carry 2.7 MB it never reads (see site/next.config.ts).
set -euo pipefail

server="$(cd "$(dirname "$0")/.." && pwd)/site/.next/server/app/api"

# Prints "yes" or "no": whether a route's trace lists the town list. A trace that is missing or
# unreadable fails the check rather than reading as "no".
lists_towns() {
  node -e '
    const file = process.argv[1];
    let trace;
    try {
      trace = JSON.parse(require("node:fs").readFileSync(file, "utf8"));
    } catch (error) {
      console.error(`Cannot read the trace ${file} (did the build run?): ${error.message}`);
      process.exit(2);
    }
    if (!Array.isArray(trace.files)) {
      console.error(`The trace ${file} has no file list`);
      process.exit(2);
    }
    console.log(trace.files.some((path) => path.endsWith("routing/data/towns.tsv")) ? "yes" : "no");
  ' "$server/$1/route.js.nft.json"
}

towns="$(lists_towns towns)"
routes="$(lists_towns routes)"
if [[ "$towns" != yes ]]; then
  echo "/api/towns doesn't ship routing/data/towns.tsv: its trace leaves it out" >&2
  exit 1
fi
if [[ "$routes" != no ]]; then
  echo "/api/routes ships routing/data/towns.tsv, which it never reads" >&2
  exit 1
fi
echo "Traces: the town list ships with /api/towns only"
