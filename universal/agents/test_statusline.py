"""Tests for home/.claude/statusline-command.sh: its context and title sections.

Run with `mise run test`. Each test feeds the script status line JSON, as
Claude Code does, and checks the section it prints.
"""

import json
import os
import re
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent / "home/.claude/statusline-command.sh"
ANSI = re.compile(r"\x1b\[[0-9;]*m")
GREEN, YELLOW, ORANGE, RED = "\x1b[32m", "\x1b[33m", "\x1b[38;5;208m", "\x1b[31m"


def context_window(tokens: int, size: int, used_percentage=None) -> dict:
    window = {"total_input_tokens": tokens, "context_window_size": size}
    if used_percentage is not None:
        window["used_percentage"] = used_percentage
    return window


class StatuslineContextTest(unittest.TestCase):
    def setUp(self):
        # The script caches rate limits under ~/.cache
        self._home = tempfile.TemporaryDirectory()

    def tearDown(self):
        self._home.cleanup()

    def section(self, window: dict) -> str:
        """Returns the context section, colors included."""
        out = subprocess.run(
            ["bash", str(SCRIPT)],
            input=json.dumps({"context_window": window}),
            capture_output=True,
            text=True,
            check=True,
            env={**os.environ, "HOME": self._home.name},
        ).stdout
        sections = [s for s in out.rstrip("\n").split(" \x1b[38;5;247m│\x1b[0m ")]
        context = [s for s in sections if re.search(r"\d+k", ANSI.sub("", s))]
        self.assertEqual(len(context), 1, out)
        return context[0]

    def text(self, window: dict) -> str:
        return ANSI.sub("", self.section(window))

    def test_issue_table(self):
        # Tokens, used_percentage, shown; the model's full window is 1M.
        for tokens, pct, shown in [
            (150_000, 38, "150k/400k 38%"),
            (380_000, 95, "380k/400k 95%"),
            (5_000, 1, "5k 1%"),
            (120_000, 40, "120k/300k 40%"),
            (30_000, 10, "30k/300k 10%"),
            (45_000, 9, "45k 9%"),
            (90_000, 45, "90k/200k 45%"),
            (260_000, 26, "260k/1000k 26%"),
        ]:
            with self.subTest(tokens=tokens, pct=pct):
                self.assertEqual(
                    self.text(context_window(tokens, 1_000_000, pct)), shown
                )

    def test_fractional_percentage(self):
        self.assertEqual(
            self.text(context_window(150_000, 1_000_000, 37.5)), "150k/400k 38%"
        )

    def test_400k_is_not_a_candidate_above_the_full_window(self):
        # A 200k model with auto-compact off: 100k is 50% of the full window
        self.assertEqual(
            self.text(context_window(100_000, 200_000, 50)), "100k/200k 50%"
        )

    def test_without_used_percentage_uses_the_full_window(self):
        self.assertEqual(
            self.text(context_window(150_000, 1_000_000)), "150k/1000k 15%"
        )

    def test_colors_stay_on_token_counts_and_the_full_window(self):
        # 380k is 95% of a 400k auto-compact window: red by tokens (>= 250k)
        self.assertTrue(
            self.section(context_window(380_000, 1_000_000, 95)).startswith(RED)
        )
        # 90k is 90% of a 100k auto-compact window, but few tokens: green
        self.assertTrue(
            self.section(context_window(90_000, 1_000_000, 90)).startswith(GREEN)
        )
        self.assertTrue(
            self.section(context_window(150_000, 1_000_000, 38)).startswith(YELLOW)
        )
        self.assertTrue(
            self.section(context_window(210_000, 1_000_000, 53)).startswith(ORANGE)
        )
        # 80% of a small model's full window is red too
        self.assertTrue(
            self.section(context_window(170_000, 200_000, 85)).startswith(RED)
        )


BOLD = "\x1b[1m"


class StatuslineTitleTest(unittest.TestCase):
    def setUp(self):
        self._dir = tempfile.TemporaryDirectory()
        self.transcript = Path(self._dir.name) / "transcript.jsonl"

    def tearDown(self):
        self._dir.cleanup()

    def first_section(self, *entries: dict) -> str:
        """Writes the transcript, then returns the first section printed."""
        self.transcript.write_text(
            "".join(json.dumps(entry) + "\n" for entry in entries)
        )
        out = subprocess.run(
            ["bash", str(SCRIPT)],
            input=json.dumps(
                {"transcript_path": str(self.transcript), "model": {"id": "m"}}
            ),
            capture_output=True,
            text=True,
            check=True,
            env={**os.environ, "HOME": self._dir.name},
        ).stdout
        return out.rstrip("\n").split(" \x1b[38;5;247m│\x1b[0m ")[0]

    def test_generated_title_in_bold(self):
        self.assertEqual(
            self.first_section(
                {"type": "user", "message": {"content": "hi"}},
                {"type": "ai-title", "aiTitle": "Old title"},
                {"type": "ai-title", "aiTitle": "Dotfiles updates"},
            ),
            BOLD + "Dotfiles updates\x1b[0m",
        )

    def test_rename_wins_over_a_later_generated_title(self):
        self.assertEqual(
            ANSI.sub(
                "",
                self.first_section(
                    {"type": "custom-title", "customTitle": "first rename"},
                    {"type": "custom-title", "customTitle": "my rename"},
                    {"type": "ai-title", "aiTitle": "Generated"},
                ),
            ),
            "my rename",
        )

    def test_long_title_is_cut_to_40_characters(self):
        title = ANSI.sub(
            "",
            self.first_section({"type": "ai-title", "aiTitle": "ż" * 30 + "x" * 30}),
        )
        self.assertEqual(title, "ż" * 30 + "x" * 9 + "…")

    def test_title_quoted_in_a_message_is_not_used(self):
        quoted = '{"type":"ai-title","aiTitle":"fake"}'
        self.assertEqual(
            ANSI.sub(
                "",
                self.first_section({"type": "user", "message": {"content": quoted}}),
            ),
            "m",
        )

    def test_no_title_leaves_the_model_first(self):
        self.assertEqual(ANSI.sub("", self.first_section({"type": "user"})), "m")


if __name__ == "__main__":
    unittest.main()
