"""Tests for home/.local/bin/claude-sessions. Run with `mise run test`."""

import importlib.machinery
import importlib.util
import json
import os
import stat
import subprocess
import tempfile
import time
import unittest
import unittest.mock
from pathlib import Path
from unittest import mock

SCRIPT = Path(__file__).resolve().parent / "home/.local/bin/claude-sessions"

loader = importlib.machinery.SourceFileLoader("claude_sessions", str(SCRIPT))
spec = importlib.util.spec_from_loader(loader.name, loader)
sessions = importlib.util.module_from_spec(spec)
loader.exec_module(sessions)


def agent(key, status, **fields):
    return {"sessionId": key, "name": key, "status": status, "cwd": "/x/app"} | fields


def pane(visible=False, unattended=False):
    return {
        "pane": "%1",
        "location": "main:0.0",
        "visible": visible,
        "unattended": unattended,
    }


class UpdateTest(unittest.TestCase):
    def setUp(self):
        self.memory = {}

    def update(self, *agents, panes=None, parents=None, now=1000):
        result, self.memory = sessions.update(
            list(agents), panes or {}, parents or {}, self.memory, now
        )
        return result

    def status(self, *args, **kwargs):
        return self.update(*args, **kwargs)[0]["status"]

    def test_finished_session_is_done_until_seen(self):
        self.assertEqual(self.status(agent("a", "busy", pid=5)), "working")
        idle = agent("a", "idle", pid=5)
        self.assertEqual(self.status(idle, panes={5: pane()}), "done")
        self.assertEqual(self.status(idle, panes={5: pane()}), "done")
        self.assertEqual(self.status(idle, panes={5: pane(visible=True)}), "idle")
        self.assertEqual(self.status(idle, panes={5: pane()}), "idle")

    def test_finishing_on_screen_is_not_done(self):
        self.update(agent("a", "busy", pid=5))
        idle = agent("a", "idle", pid=5)
        self.assertEqual(self.status(idle, panes={5: pane(visible=True)}), "idle")

    def test_a_new_prompt_counts_as_seen(self):
        self.update(agent("a", "busy"))
        self.assertEqual(self.status(agent("a", "idle")), "done")
        self.assertEqual(self.status(agent("a", "busy")), "working")

    def test_first_met_while_idle_is_idle(self):
        session = self.update(agent("a", "idle"))[0]
        self.assertEqual((session["status"], session["since"]), ("idle", None))

    def test_done_expires(self):
        self.update(agent("a", "busy"))
        self.assertEqual(self.status(agent("a", "idle"), now=2000), "done")
        later = 2001 + sessions.DONE_FOR
        self.assertEqual(self.status(agent("a", "idle"), now=later), "idle")

    def test_since_is_when_the_status_changed(self):
        self.update(agent("a", "busy"), now=1000)
        waiting = agent("a", "waiting", waitingFor="permission prompt")
        self.update(waiting, now=1500)
        session = self.update(waiting, now=1600)[0]
        self.assertEqual(session["since"], 1500)
        self.assertEqual(session["reason"], "permission prompt")

    def test_most_urgent_first(self):
        self.update(*(agent(name, "busy") for name in "abcd"), now=1)
        self.update(agent("a", "busy"), agent("b", "idle"), agent("c", "idle"), now=2)
        result = self.update(
            agent("e", "idle"),
            agent("a", "busy"),
            agent("b", "idle"),
            agent("c", "waiting"),
            now=3,
        )
        self.assertEqual([s["id"] for s in result], ["c", "b", "a", "e"])

    def test_longest_waiting_first(self):
        self.update(*(agent(name, "busy") for name in "abcd"), now=1)
        busy = agent("c", "busy"), agent("d", "busy")
        self.update(agent("a", "idle"), agent("b", "busy"), *busy, now=2)
        result = self.update(agent("a", "idle"), agent("b", "idle"), *busy, now=3)
        self.assertEqual([s["id"] for s in result][:2], ["a", "b"])

    def test_background_work_is_not_done(self):
        work = mock.patch.object(
            sessions, "background_work", return_value=["shell: Wait", "monitor: CI"]
        )
        with work:
            session = self.update(agent("a", "busy"))[0]
            self.assertEqual(session["status"], "background")
            self.assertEqual(session["reason"], "waits for shell: Wait +1")
            # Claude Code says idle once nothing runs, even without a new turn
            self.assertEqual(self.status(agent("a", "idle")), "done")

    def test_only_a_server_left_is_done(self):
        self.update(agent("a", "busy"))
        with mock.patch.object(sessions, "background_work", return_value=[]):
            self.assertEqual(self.status(agent("a", "busy")), "done")

    def test_unattended_sessions_come_last_unless_they_ask(self):
        panes = {5: pane(unattended=True)}
        self.update(agent("a", "busy", pid=5), agent("b", "idle"), panes=panes)
        ended = agent("a", "idle", pid=5)
        result = self.update(ended, agent("b", "idle"), panes=panes)
        self.assertEqual(
            [(s["id"], s["status"]) for s in result],
            [("b", "idle"), ("a", "unattended")],
        )
        self.assertEqual(result[1]["reason"], "finished")
        asks = agent("a", "waiting", pid=5)
        self.assertEqual(self.status(asks, panes=panes), "needs-you")

    def test_background_sessions_use_state(self):
        blocked = {"sessionId": "a", "state": "blocked", "cwd": "/x"}
        working = {"sessionId": "b", "state": "working", "cwd": "/x"}
        result = self.update(blocked, working)
        self.assertEqual([s["status"] for s in result], ["needs-you", "working"])

    def test_finds_the_pane_of_a_parent_shell(self):
        result = self.update(
            agent("a", "busy", pid=9), panes={5: pane()}, parents={9: 7, 7: 5, 5: 1}
        )
        self.assertEqual(result[0]["location"], "main:0.0")

    def test_forgets_ended_sessions(self):
        self.update(agent("a", "busy"))
        self.update()
        self.assertEqual(self.memory, {})

    def test_worktrees_belong_to_their_repo(self):
        cwd = "/home/me/dotfiles/.claude/worktrees/new-thing"
        self.assertEqual(sessions.project_name(cwd), "dotfiles")
        self.assertEqual(sessions.worktree_name(cwd + "/src"), "new-thing")
        self.assertEqual(sessions.worktree_name("/home/me/dotfiles"), "")
        self.assertIn("(dotfiles/new-thing ·", self.row(cwd))
        self.assertIn("(dotfiles ·", self.row("/home/me/dotfiles"))

    def row(self, cwd):
        session = self.update(agent("a", "busy", cwd=cwd))[0]
        return sessions.row(session, 1000, False)

    def test_picker_marks_the_pane_you_came_from(self):
        listed = self.update(agent("a", "busy", pid=5), panes={5: pane()})
        self.assertTrue(sessions.picker_rows(listed, "%1").startswith("%1\t▸ "))
        self.assertTrue(sessions.picker_rows(listed, "%2").startswith("%1\t  "))
        without_pane = self.update(agent("b", "busy"))
        self.assertTrue(sessions.picker_rows(without_pane, None).startswith("-\t  "))

    def test_control_characters_cannot_break_a_row(self):
        session = self.update(agent("a", "busy", name="one\ttwo\n\x1b[31mthree"))[0]
        self.assertEqual(session["title"], "one two [31mthree")


class BackgroundTest(unittest.TestCase):
    def setUp(self):
        cache = tempfile.TemporaryDirectory()
        self.addCleanup(cache.cleanup)
        environment = mock.patch.dict(os.environ, XDG_CACHE_HOME=cache.name)
        environment.start()
        self.addCleanup(environment.stop)

    def record(self, name, *commands):
        tasks = [{"type": "shell", "command": command} for command in commands]
        event = {"session_id": "a", "hook_event_name": name, "background_tasks": tasks}
        sessions.record_background(event)
        return sessions.background_work("a")

    def test_remembers_work_until_the_next_turn(self):
        self.assertEqual(self.record("Stop", "sleep 9"), ["shell: sleep 9"])
        self.assertIsNone(self.record("UserPromptSubmit"))
        self.assertEqual(self.record("Stop", "pnpm dev"), [])
        self.assertIsNone(self.record("Stop"))
        self.record("Stop", "sleep 9")
        self.assertIsNone(self.record("SessionEnd"))

    def test_survives_bad_input(self):
        for text in ("", "[]", "{}", "not JSON"):
            hook = [str(SCRIPT), "hook"]
            result = subprocess.run(hook, input=text, text=True, stderr=-3, check=False)
            self.assertEqual(result.returncode, 0)

    def test_tells_servers_from_work(self):
        servers = (
            "pnpm dev",
            "cd app && npm run dev",
            "pnpm --filter web start",
            "npm run dev:web",
            "npx vite --port 3000",
            "vite",
            "next dev",
            "python3 -m http.server 8000",
            "docker compose up",
            "tail -n 5 -f log.txt",
            "tsc --watch",
        )
        work = (
            "npm test",
            "pnpm build",
            "pnpm vitest run",
            "npx vite build",
            "gh run watch 123",
            "sleep 60; gh pr checks",
            "make deploy",
            "pnpm install && ./start.sh",
            "jest --watch=false",
            "cat devices/start",
        )
        for command in servers:
            self.assertTrue(sessions.SERVER.search(command), command)
        for command in work:
            self.assertFalse(sessions.SERVER.search(command), command)


class FormatTest(unittest.TestCase):
    def test_tmux_status_hides_zeros_and_idle(self):
        listed = [{"status": s} for s in ("needs-you", "working", "working", "idle")]
        self.assertEqual(
            sessions.tmux_status(listed),
            "#[fg=#{@thm_red}]1 needs you#[default] · "
            "#[fg=#{@thm_yellow}]2 working#[default] ",
        )
        self.assertEqual(sessions.tmux_status([{"status": "idle"}]), "")
        self.assertIn("2 need you", sessions.tmux_status([listed[0]] * 2))

    def test_age(self):
        ages = [sessions.age(0, now) for now in (59, 3599, 7200, 200_000)]
        self.assertEqual(ages, ["0m", "59m", "2h", "2d"])
        self.assertEqual(sessions.age(None, 5), "")


class UsageTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.home = Path(temporary.name)
        (self.home / ".cache").mkdir()
        patch = mock.patch.object(sessions.Path, "home", return_value=self.home)
        patch.start()
        self.addCleanup(patch.stop)

    def usage(self, now=1000, **limits):
        saved = {"updated_at_epoch": 900, "rate_limits": limits}
        cache = self.home / ".cache/claude-rate-limits.json"
        cache.write_text(json.dumps(saved))
        return sessions.current_usage(now)

    def test_reports_the_plan_limits(self):
        usage = self.usage(
            five_hour={"used_percentage": 28.6, "resets_at": 900},
            seven_day={"used_percentage": 40, "resets_at": 5000},
        )
        self.assertEqual(
            usage["windows"],
            [
                {"window": "five_hour", "percent": 0, "resets": None},
                {"window": "seven_day", "percent": 40, "resets": 5000},
            ],
        )

    def test_parses_what_usage_prints(self):
        text = """You are currently using your subscription

Current session: 53% used · 4h 20m of 5h · resets Dec 30, 9:40pm (Europe/Warsaw)
Current week (all models): 4% used · day 3 of 7 · resets Jan 2, 11pm (Europe/Warsaw)
"""
        now = 1798640000  # 2026-12-30T14:13:20Z
        limits = sessions.parse_usage(text, now)
        self.assertEqual(limits["five_hour"]["used_percentage"], 53)
        self.assertEqual(limits["five_hour"]["resets_at_iso"], "2026-12-30T20:40:00Z")
        self.assertEqual(limits["seven_day"]["resets_at_iso"], "2027-01-02T22:00:00Z")
        self.assertEqual(sessions.parse_usage("Current session: $3.10", now), {})
        unused = sessions.parse_usage("Current session: 0% used", now)
        self.assertEqual(unused, {"five_hour": {"used_percentage": 0}})

    def test_hidden_without_current_plan_limits(self):
        window = {"used_percentage": 40, "resets_at": 5000}
        self.assertIsNone(self.usage(now=6000, seven_day=window))
        (self.home / ".cache/claude-rate-limits.json").unlink()
        self.assertIsNone(sessions.current_usage(1000))


class CommandTest(unittest.TestCase):
    """Runs the script with fake `claude` and `tmux` commands."""

    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.home = Path(temporary.name)
        (self.home / "bin").mkdir()
        self.answer = self.home / "agents.json"
        self.calls = self.home / "calls"
        self.command("claude", f'echo x >>"{self.calls}"\ncat "{self.answer}"')
        self.command("tmux", "exit 1")

    def command(self, name, script):
        path = self.home / "bin" / name
        path.write_text(f"#!/bin/sh\n{script}\n")
        path.chmod(path.stat().st_mode | stat.S_IXUSR)

    def run_script(self, *arguments):
        env = {"HOME": str(self.home), "PATH": f"{self.home}/bin:{os.environ['PATH']}"}
        return subprocess.run(
            [SCRIPT, *arguments], env=env, capture_output=True, text=True, check=True
        ).stdout

    def test_reuses_the_answer_until_a_session_file_changes(self):
        files = self.home / ".claude/sessions"
        files.mkdir(parents=True)
        self.answer.write_text(json.dumps([agent("a", "busy")]))
        self.assertIn("working", self.run_script())
        self.run_script()
        self.assertEqual(self.calls.read_text().count("x"), 1)

        self.answer.write_text(json.dumps([agent("a", "idle")]))
        (files / "1.json").write_text("{}")
        self.assertIn("done", self.run_script())
        self.assertEqual(self.calls.read_text().count("x"), 2)

    def test_keeps_the_last_answer_when_claude_fails(self):
        self.answer.write_text(json.dumps([agent("a", "busy")]))
        self.run_script()
        self.command("claude", "exit 1")
        (self.home / ".claude/sessions").mkdir(parents=True)
        (self.home / ".claude/sessions/1.json").write_text("{}")
        self.assertIn("working", self.run_script())

    def test_desktop_sessions_have_the_id_of_the_app(self):
        self.answer.write_text(json.dumps([agent("a", "busy", pid=7)]))
        files = self.home / ".claude/sessions"
        files.mkdir(parents=True)
        (files / "7.json").write_text('{"hostSessionId": "local_a-1"}')
        self.assertIn("desktop app", self.run_script())
        self.answer.write_text(json.dumps([agent("b", "busy", pid=8)]))
        (files / "8.json").write_text('{"hostSessionId": "x & calc"}')
        self.assertIn("no tmux pane", self.run_script())

    def usage_command(self, epoch=None, answer="echo 'Current session: 7% used'"):
        """Runs `usage` with limits saved at the given time, if any."""
        self.command("claude", f'echo x >>"{self.calls}"\n{answer}')
        file = self.home / ".cache/claude-rate-limits.json"
        file.parent.mkdir(exist_ok=True)
        if epoch is not None:
            limits = {"five_hour": {"used_percentage": 3}}
            saved = {"updated_at_epoch": int(epoch), "rate_limits": limits}
            file.write_text(json.dumps(saved))
        return json.loads(self.run_script("usage"))["rate_limits"]["five_hour"]

    def test_usage_reuses_a_fresh_answer(self):
        usage = self.usage_command(time.time() - 10)
        self.assertEqual(usage["used_percentage"], 3)
        self.assertFalse(self.calls.exists())

    def test_usage_replaces_a_missing_or_old_answer(self):
        self.assertEqual(self.usage_command()["used_percentage"], 7)
        usage = self.usage_command(time.time() - 90)
        self.assertEqual(usage["used_percentage"], 7)
        self.assertEqual(self.calls.read_text().count("x"), 2)

    def test_usage_fails_rather_than_print_old_limits(self):
        # What the command prints in the sandbox
        for answer in ("exit 1", "echo 'Usage: 0 input, 0 output'"):
            with self.assertRaises(subprocess.CalledProcessError) as raised:
                self.usage_command(time.time() - 90, answer)
            self.assertEqual(raised.exception.stdout, "")
            self.assertIn("no plan limits", raised.exception.stderr)

    def test_watch_shows_usage_without_asking_again(self):
        self.usage_command()
        (self.home / ".cache/claude-sessions/state.json").unlink(missing_ok=True)
        self.command("claude", f'echo "$*" >>"{self.calls}"\necho "[]"')
        env = {"HOME": str(self.home), "PATH": f"{self.home}/bin:{os.environ['PATH']}"}
        with subprocess.Popen(
            [SCRIPT, "watch"], env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE
        ) as process:
            process.stdout.readline()
            process.stdin.close()
            process.wait(timeout=5)
        self.assertNotIn("/usage", self.calls.read_text())

    def test_watch_stops_when_stdin_closes(self):
        self.answer.write_text("[]")
        env = {"HOME": str(self.home), "PATH": f"{self.home}/bin:{os.environ['PATH']}"}
        with subprocess.Popen(
            [SCRIPT, "watch"], env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE
        ) as process:
            self.assertEqual(json.loads(process.stdout.readline())["sessions"], [])
            self.assertIsNone(process.poll())
            process.stdin.close()
            self.assertEqual(process.wait(timeout=5), 0)

    def test_go_and_popup_use_the_last_client(self):
        self.command(
            "tmux",
            f"""echo "$*" >> {self.home}/tmux
if [ "$1" = list-clients ]; then printf '5\\told\\n9\\tnew\\n'; fi""",
        )
        self.run_script("go", "%3")
        self.run_script("popup")
        calls = (self.home / "tmux").read_text()
        self.assertIn("switch-client -c new -t %3", calls)
        self.assertRegex(calls, "run-shell -b tmux display-popup -c new .*--client new")

    def test_removes_marks_without_sessions_or_a_cache(self):
        self.answer.write_text("[]")
        pane = "1\\t%1\\tmain:0.0\\t1\\t@1\\tdone\\t\\tmain\\n"
        self.command(
            "tmux",
            f"""echo "$*" >> {self.home}/tmux
if [ "$1" = list-panes ]; then printf '{pane.replace("%", "%%")}'; fi""",
        )
        self.run_script("tmux-status")
        calls = (self.home / "tmux").read_text()
        self.assertIn("set-option -wu -t @1 @claude_status", calls)

    def test_finds_the_pane_of_a_named_client(self):
        clients = "%1\told\n%2\tnew\n"
        with unittest.mock.patch.object(sessions, "output", return_value=clients):
            self.assertEqual(sessions.current_pane("new"), "%2")
            self.assertIsNone(sessions.current_pane("gone"))

    def test_marks_the_windows_that_wait(self):
        def window(name, pane, mark=""):
            return {"pane": pane, "window": name, "mark": mark}

        panes = {
            1: window("@1", "%1"),
            2: window("@1", "%2"),
            3: window("@2", "%3", "done"),
            4: window("@3", "%4", "done"),
        }
        listed = [
            {"pane": "%2", "status": "needs-you"},
            {"pane": "%1", "status": "done"},
            {"pane": "%3", "status": "done"},
            {"pane": "%4", "status": "idle"},
            {"pane": None, "status": "done"},
        ]
        with unittest.mock.patch.object(sessions, "output") as output:
            sessions.mark_windows(panes, listed)
            set_mark = "set-option -w -t @1 @claude_status needs-you"
            remove_mark = "set-option -wu -t @3 @claude_status"
            self.assertEqual(
                " ".join(output.call_args.args), f"tmux {set_mark} ; {remove_mark}"
            )
            output.reset_mock()
            sessions.mark_windows({5: window("@4", "%5")}, [])
            output.assert_not_called()

    def test_no_sessions(self):
        self.answer.write_text("[]")
        self.assertEqual(self.run_script("tmux-status"), "\n")
        self.assertIn("No Claude Code sessions", self.run_script())


if __name__ == "__main__":
    unittest.main()
