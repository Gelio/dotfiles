"""Tests for stowed-wsl/.local/bin/claude-keep-awake: which hook events keep
Windows awake, and when a lease ends.

Run with `mise run test`. Nothing here starts a Windows program.
"""

import importlib.machinery
import importlib.util
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

SCRIPT = Path(__file__).resolve().parent / "stowed-wsl/.local/bin/claude-keep-awake"
loader = importlib.machinery.SourceFileLoader("claude_keep_awake", str(SCRIPT))
loader.set_data = lambda *args, **kwargs: None  # no .pyc next to the script
keep_awake = importlib.util.module_from_spec(
    importlib.util.spec_from_loader(loader.name, loader)
)
loader.exec_module(keep_awake)

NOW = 1_000_000.0
TASK = {"id": "1", "type": "shell", "status": "running"}


class LeaseTest(unittest.TestCase):
    def setUp(self):
        self._dir = tempfile.TemporaryDirectory()
        self.addCleanup(self._dir.cleanup)
        self.dir = Path(self._dir.name)

    def send(self, name: str, session="a", pid=None, **fields) -> None:
        event = {"hook_event_name": name, "session_id": session, **fields}
        keep_awake.record(event, self.dir, NOW, pid)

    def awake(self, after: float = 1) -> bool:
        return keep_awake.has_lease(self.dir, NOW + after)

    def test_awake_during_a_turn(self):
        self.assertFalse(self.awake())
        self.send("UserPromptSubmit")
        self.assertTrue(self.awake())

    def test_turn_end_releases(self):
        for event in (
            {"name": "Stop", "background_tasks": [], "session_crons": []},
            {"name": "Interrupt"},
            {"name": "SessionEnd"},
            {"name": "StopFailure", "error": "server_error"},
        ):
            with self.subTest(event=event):
                self.send("UserPromptSubmit")
                self.send(**event)
                self.assertFalse(self.awake())

    def test_a_tool_call_replaces_a_lost_lease(self):
        self.send("UserPromptSubmit")
        self.send("StopFailure", error="server_error")
        self.assertFalse(self.awake())
        self.send("PostToolUse")
        self.assertTrue(self.awake())
        self.send("Stop")
        self.assertFalse(self.awake())

    def test_a_tool_call_keeps_a_valid_lease(self):
        self.send("UserPromptSubmit")
        self.send("PostToolUse")
        self.assertTrue(self.awake(after=keep_awake.TURN_LEASE - 1))

    def test_background_work_holds_for_a_while(self):
        self.send("Stop", background_tasks=[TASK])
        self.assertTrue(self.awake())
        self.assertFalse(self.awake(after=keep_awake.BACKGROUND_LEASE))

    def test_usage_limit_holds_until_the_window_resets(self):
        self.send("StopFailure", error="rate_limit")
        self.assertTrue(self.awake(after=5 * keep_awake.HOUR))
        self.assertFalse(self.awake(after=6 * keep_awake.HOUR))

    def test_one_session_ending_keeps_the_other(self):
        self.send("UserPromptSubmit", session="a")
        self.send("UserPromptSubmit", session="b")
        self.send("Stop", session="a")
        self.assertTrue(self.awake())

    @unittest.skipUnless(Path("/proc/self/stat").exists(), "needs /proc")
    def test_lease_ends_with_its_process(self):
        self.send("UserPromptSubmit", pid=os.getpid())
        self.assertTrue(self.awake())
        lease = next(self.dir.glob("*.lease"))
        lease.write_text(
            f'{{"expires": {NOW + 100}, "pid": {os.getpid()}, "start": "0"}}'
        )
        self.assertFalse(self.awake())

    def test_finds_the_agent_above_the_hook(self):
        # pid: (name, parent)
        for agent in ("claude", "codex"):
            tree = {30: ("sh", 20), 20: (agent, 10), 10: ("zsh", 1)}

            def read_text(path, tree=tree):
                name, parent = tree[int(path.parent.name)]
                return f"{name}\n" if path.name == "comm" else f"0 ({name}) S {parent}"

            with (
                self.subTest(agent=agent),
                mock.patch.object(keep_awake.os, "getppid", return_value=30),
                mock.patch.object(Path, "read_text", read_text),
            ):
                self.assertEqual(keep_awake.agent_pid(), 20)

    def test_status_lists_leases_without_removing_any(self):
        self.send("UserPromptSubmit", session="a", cwd="/x/app")
        self.send("StopFailure", session="b", error="rate_limit")
        self.send("Stop", session="c", background_tasks=[TASK])
        with mock.patch.object(keep_awake, "read_update_settings", return_value=None):
            later = NOW + 3 * keep_awake.HOUR
            status = keep_awake.read_status(self.dir, later)
        self.assertEqual(
            [(lease["session"], lease["reason"]) for lease in status["leases"]],
            [("a", "working"), ("b", "waiting for the usage limit")],
        )
        self.assertFalse(status["awake"])
        self.assertEqual(len(list(self.dir.glob("*.lease"))), 3)
        text = keep_awake.describe(status, task_registered=False)
        self.assertIn("may sleep, although sessions are working", text)
        self.assertIn("app: working", text)
        self.assertIn("Updates:  unknown", text)
        status["updates_known"] = True
        self.assertIn(
            "Updates:  not paused", keep_awake.describe(status, task_registered=True)
        )

    @unittest.skipUnless(Path("/proc/self/stat").exists(), "needs /proc")
    def test_awake_only_while_the_watcher_lives(self):
        self.assertFalse(keep_awake.is_watching(self.dir))
        pid = os.getpid()
        for start, watching in ((keep_awake.process_start(pid), True), ("0", False)):
            (self.dir / "watch.json").write_text(
                json.dumps({"pid": pid, "start": start})
            )
            self.assertEqual(keep_awake.is_watching(self.dir), watching)

    def test_reads_the_update_pause(self):
        text = "    PauseUpdatesExpiryTime    REG_SZ    1970-01-12T14:46:40Z\r\n"
        self.assertEqual(keep_awake.parse_pause(text, NOW), NOW + 3600)
        self.assertIsNone(keep_awake.parse_pause(text, NOW + 3600))
        self.assertIsNone(keep_awake.parse_pause("", NOW))

    def test_off_file(self):
        self.send("UserPromptSubmit")
        (self.dir / "off").touch()
        self.assertFalse(self.awake())


if __name__ == "__main__":
    unittest.main()
