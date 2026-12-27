#!/usr/bin/env bash
# Says in $GITHUB_OUTPUT whether this deploy run should put its commit live (current=true): only
# while main still holds it and no later commit there changes the site. A later push of notes
# alone starts no run (deploy.yml's paths-ignore), so it must not stop this one deploying.
#
#   scripts/deploy-is-current.sh    (GITHUB_SHA, GITHUB_REPOSITORY, GH_TOKEN)
set -euo pipefail

compare=$(gh api "repos/$GITHUB_REPOSITORY/compare/$GITHUB_SHA...main" \
  --jq '.status, (.files | length), (.files[] | .filename, (.previous_filename // empty))')
status=$(sed -n 1p <<< "$compare")
count=$(sed -n 2p <<< "$compare")
# Keep in step with paths-ignore in deploy.yml. A renamed file counts by both names, so moving
# site code into docs/ still counts as changing the site.
site_files=$(tail -n +3 <<< "$compare" | grep -Ev '^docs/|\.md$' || true)

current=true
if [ "$status" != identical ] && [ "$status" != ahead ]; then
  echo "::notice::main no longer holds this commit"
  current=false
# The answer lists at most 300 files; a list that long counts as changing the site.
elif [ -n "$site_files" ] || [ "$count" -ge 300 ]; then
  echo "::notice::a later commit on main changes the site; its own run deploys it"
  current=false
fi
echo "current=$current" >> "$GITHUB_OUTPUT"
