"""Runs the lint-on-edit hook the way Claude Code does, on real files, and checks its exit codes."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from uuid import uuid4

HOOK = Path(__file__).resolve().parents[1] / "lint-edited-file.py"
ROOT = HOOK.parents[2]


def run_hook(file_path: Path, project: Path = ROOT) -> subprocess.CompletedProcess[str]:
    return subprocess.run(  # noqa: S603
        [sys.executable, str(HOOK)],
        input=json.dumps({"tool_input": {"file_path": str(file_path)}}),
        capture_output=True,
        text=True,
        check=False,
        env={**os.environ, "CLAUDE_PROJECT_DIR": str(project)},
    )


class LintEditedFileTest(unittest.TestCase):
    def setUp(self) -> None:
        if not (ROOT / "site" / "node_modules").is_dir():
            self.skipTest("run pnpm install in site/ first (scripts/check.sh hooks does)")
        # Under src/ so Biome lints it like any app file; removed even when a test fails.
        self.file = ROOT / "site" / "src" / f"hook-test-{uuid4().hex}.ts"
        self.addCleanup(self.file.unlink, missing_ok=True)

    def test_a_clean_edit_passes(self) -> None:
        self.file.write_text("export const answer = 42;\n")
        result = run_hook(self.file)
        self.assertEqual((result.returncode, result.stderr), (0, ""))

    def test_a_fixable_problem_is_fixed_in_place(self) -> None:
        self.file.write_text("export const answer   =   42\n")
        result = run_hook(self.file)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.file.read_text(), "export const answer = 42;\n")

    def test_a_problem_it_cannot_fix_goes_back_to_the_agent(self) -> None:
        # Biome's only fix for a debugger statement is an unsafe one, which --write leaves.
        self.file.write_text("export function answer() {\n  debugger;\n  return 42;\n}\n")
        result = run_hook(self.file)
        self.assertEqual(result.returncode, 2)
        self.assertIn(self.file.name, result.stderr)
        self.assertIn("noDebugger", result.stderr)

    def test_a_file_outside_the_site_is_left_alone(self) -> None:
        result = run_hook(ROOT / "README.md")
        self.assertEqual((result.returncode, result.stderr), (0, ""))


class WithoutDependenciesTest(unittest.TestCase):
    def test_missing_node_modules_tells_the_user_without_blocking(self) -> None:
        with tempfile.TemporaryDirectory() as project:
            file = Path(project) / "site" / "page.ts"
            file.parent.mkdir()
            file.write_text("export const answer = 42;\n")
            result = run_hook(file, project=Path(project))
        self.assertEqual(result.returncode, 1)
        self.assertIn("pnpm install", result.stderr)


if __name__ == "__main__":
    unittest.main()
