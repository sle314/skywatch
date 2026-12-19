#!/usr/bin/env python3
"""Formats and lints a file right after it is edited, and hands what is left back to the agent.

Exit code 2 makes Claude Code show stderr to the agent, so it fixes problems as it goes
instead of meeting them all at the commit hook.
"""

import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(os.environ.get("CLAUDE_PROJECT_DIR", Path(__file__).resolve().parents[2])).resolve()
SITE_SUFFIXES = {".ts", ".tsx", ".js", ".mjs", ".cjs", ".json", ".jsonc", ".css"}


def commands(path: Path) -> tuple[Path, list[list[str]]] | None:
    rel = path.relative_to(ROOT)
    if rel.parts[0] == "site" and path.suffix in SITE_SUFFIXES:
        target = str(path.relative_to(ROOT / "site"))
        return ROOT / "site", [
            ["pnpm", "exec", "biome", "check", "--write", "--no-errors-on-unmatched", target],
        ]
    return None


def main() -> int:
    file_path = json.load(sys.stdin).get("tool_input", {}).get("file_path")
    if not file_path:
        return 0
    path = Path(file_path).resolve()
    if not path.is_file() or not path.is_relative_to(ROOT):
        return 0
    plan = commands(path)
    if plan is None:
        return 0
    cwd, steps = plan
    for step in steps:
        # Fixed tool commands; the edited path is only ever an argument.
        result = subprocess.run(step, cwd=cwd, capture_output=True, text=True, check=False)  # noqa: S603
        if result.returncode != 0:
            sys.stderr.write(
                f"Lint found problems in {path.relative_to(ROOT)}; fix them now:\n"
                f"{result.stdout}{result.stderr}"
            )
            return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
