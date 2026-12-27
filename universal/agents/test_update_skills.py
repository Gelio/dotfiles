"""Tests for update-skills.py, with made-up upstream repos. Run with
`mise run test`."""

import contextlib
import importlib.util
import io
import json
import tarfile
import tempfile
import unittest
from pathlib import Path
from unittest import mock

SCRIPT = Path(__file__).resolve().parent / "update-skills.py"
spec = importlib.util.spec_from_file_location("update_skills", SCRIPT)
update_skills = importlib.util.module_from_spec(spec)
spec.loader.exec_module(update_skills)


def tarball(text):
    data = io.BytesIO()
    with tarfile.open(fileobj=data, mode="w:gz") as archive:
        for path in ("repo-sha/LICENSE", "repo-sha/skills/x/SKILL.md"):
            member = tarfile.TarInfo(path)
            member.size = len(text)
            archive.addfile(member, io.BytesIO(text.encode()))
    data.seek(0)
    return tarfile.open(fileobj=data, mode="r:gz")


class UpdateSkillsTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        root = Path(temporary.name)
        self.manifest = root / "vendored-skills.json"
        self.skill = root / "skills/x/SKILL.md"
        self.skill.parent.mkdir(parents=True)
        self.skill.write_text("mine")
        (root / "links").mkdir()
        (root / "oxfmtrc").write_text("")
        self.versions = {"old": "one\n", "new": "two\n"}
        for name, value in {
            "MANIFEST": self.manifest,
            "SKILLS": root / "skills",
            "CLAUDE_SKILLS": root / "links",
            "OXFMTRC": root / "oxfmtrc",
            "latest_commit": lambda repo: "new",
            "fetch_tarball": lambda repo, commit: tarball(self.versions[commit]),
        }.items():
            patch = mock.patch.object(update_skills, name, value)
            patch.start()
            self.addCleanup(patch.stop)

    def run_script(self, *arguments, **entry):
        entry = {"repo": "a/b", "path": "skills/x", "commit": "old"} | entry
        self.manifest.write_text(json.dumps({"x": entry}))
        output = io.StringIO()
        with (
            mock.patch("sys.argv", ["update-skills.py", *arguments]),
            contextlib.redirect_stdout(output),
        ):
            update_skills.main()
        self.commit = json.loads(self.manifest.read_text())["x"]["commit"]
        return output.getvalue()

    def test_latest_overwrites_a_vendored_skill(self):
        self.run_script("--latest")
        self.assertEqual(self.skill.read_text(), "two\n")
        self.assertEqual(self.commit, "new")

    def test_latest_keeps_a_fork_and_moves_its_pin(self):
        output = self.run_script("--latest", fork=True)
        self.assertEqual(self.skill.read_text(), "mine")
        self.assertEqual(self.commit, "new")
        self.assertNotIn("none", output)

    def test_says_when_a_fork_has_no_upstream_changes(self):
        self.versions["new"] = self.versions["old"]
        self.assertIn("none", self.run_script("--latest", fork=True))

    def test_plain_run_leaves_a_fork_alone(self):
        self.assertIn("nothing new", self.run_script(fork=True))
        self.assertEqual(self.skill.read_text(), "mine")
        self.assertEqual(self.commit, "old")


if __name__ == "__main__":
    unittest.main()
