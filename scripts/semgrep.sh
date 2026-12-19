#!/usr/bin/env bash
# Scans the code with Semgrep's default rules and fails on any finding.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
image="semgrep/semgrep:1.189.0@sha256:2408c330d17e5454690bb878ecbe48161ca20dca131c763128f0dc4b01e27d40"

# As the checkout's owner, so git inside the container lists the tracked files.
exec docker run --rm --user "$(id -u):$(id -g)" --env HOME=/tmp \
  --volume "$root:/src:ro" --workdir /src "$image" \
  semgrep scan --config p/default --metrics off --error
