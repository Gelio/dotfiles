#!/usr/bin/env python3
"""Copy third-party skills from GitHub into home/.agents/skills.

vendored-skills.json lists each skill's upstream repo, folder and pinned
commit. By default this re-copies every skill at its pinned commit; --latest
moves the pins to each repo's default branch first. Review the result with
git diff: upstream changes and any local edits it overwrote both show there.

An entry with "fork": true is edited here, so its folder is never overwritten.
Its commit is the upstream version last reviewed: --latest prints what upstream
changed since then and moves the pin.

A skill folder without its own license gets the LICENSE of the closest folder
above it, up to the repo's root.

mise's experimental [skills] could replace this script; it was tried in
December 2026 (mise 2026.12.12) and dropped. See "Why not mise [skills]" in
README.md and https://github.com/Gelio/dotfiles/pull/148.
"""

import argparse
import io
import json
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
from pathlib import Path, PurePosixPath
from typing import Any

ROOT = Path(__file__).resolve().parent
MANIFEST = ROOT / "vendored-skills.json"
SKILLS = ROOT / "home/.agents/skills"
CLAUDE_SKILLS = ROOT / "home/.claude/skills"
OXFMTRC = ROOT.parent.parent / ".oxfmtrc.jsonc"


def latest_commit(repo: str) -> str:
    out = subprocess.run(
        ["git", "ls-remote", f"https://github.com/{repo}.git", "HEAD"],
        check=True,
        capture_output=True,
        text=True,
    ).stdout
    return out.split()[0]


def fetch_tarball(repo: str, commit: str) -> tarfile.TarFile:
    url = f"https://codeload.github.com/{repo}/tar.gz/{commit}"
    with urllib.request.urlopen(url, timeout=60) as response:
        data: bytes = response.read()
    return tarfile.open(fileobj=io.BytesIO(data), mode="r:gz")


LICENSE_NAMES = {"LICENSE", "LICENSE.md", "LICENSE.txt"}


def extract_folder(archive: tarfile.TarFile, folder: PurePosixPath, dest: Path):
    """Extract one folder of a GitHub tarball (prefixed <repo>-<sha>/) to dest."""
    found = False
    outer_license = None
    outer_depth = 0
    for member in archive.getmembers():
        parts = PurePosixPath(member.name).parts
        relative = PurePosixPath(*parts[1:]) if len(parts) > 1 else None
        if (
            relative is not None
            and relative.name in LICENSE_NAMES
            and folder.is_relative_to(relative.parent)
            and len(parts) > outer_depth
            and member.isfile()
        ):
            outer_license = member
            outer_depth = len(parts)
        if relative is None or not relative.is_relative_to(folder):
            continue
        if not (member.isfile() or member.isdir()):
            sys.exit(f"Refusing {member.name}: not a regular file or folder")
        found = True
        target = dest / relative.relative_to(folder)
        if member.isdir():
            target.mkdir(parents=True, exist_ok=True)
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        _ = target.write_bytes(read_member(archive, member))
        target.chmod(0o755 if member.mode & 0o111 else 0o644)
    if not found:
        sys.exit(f"{folder} not found in the archive")
    has_license = any((dest / name).exists() for name in LICENSE_NAMES)
    if outer_license and not has_license:
        license_path = dest / PurePosixPath(outer_license.name).name
        _ = license_path.write_bytes(read_member(archive, outer_license))


def read_member(archive: tarfile.TarFile, member: tarfile.TarInfo) -> bytes:
    file = archive.extractfile(member)
    assert file is not None
    return file.read()


def show_upstream_changes(
    path: str, old: tarfile.TarFile, new: tarfile.TarFile
) -> bool:
    """Print how a skill changed upstream. Returns whether it did."""
    with tempfile.TemporaryDirectory() as temporary:
        for name, archive in (("old", old), ("new", new)):
            folder = Path(temporary) / name
            folder.mkdir()
            extract_folder(archive, PurePosixPath(path), folder)
        command = ["git", "diff", "--no-index", "--no-ext-diff", "old", "new"]
        # Exits with 1 when there are differences
        result = subprocess.run(command, cwd=temporary, check=False)
    if result.returncode not in (0, 1):
        sys.exit("git diff failed")
    return result.returncode == 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("names", nargs="*", help="skills to update (default: all)")
    parser.add_argument(
        "--latest",
        action="store_true",
        help="move the pins to each repo's default branch",
    )
    args = parser.parse_args()

    manifest: dict[str, dict[str, Any]] = json.loads(MANIFEST.read_text())
    unknown = set(args.names) - manifest.keys()
    if unknown:
        parser.error(f"not in {MANIFEST.name}: {', '.join(sorted(unknown))}")
    names = args.names or sorted(manifest)

    commits: dict[str, str] = {}
    archives: dict[tuple[str, str], tarfile.TarFile] = {}
    for name in names:
        skill = manifest[name]
        repo = skill["repo"]
        commit = skill["commit"]
        if args.latest:
            if repo not in commits:
                commits[repo] = latest_commit(repo)
            commit = commits[repo]
        if skill.get("fork") and commit == skill["commit"]:
            print(f"{name}: fork, nothing new upstream", flush=True)
            continue
        key = (repo, commit)
        if key not in archives:
            archives[key] = fetch_tarball(*key)

        if skill.get("fork"):
            old_key = (repo, skill["commit"])
            if old_key not in archives:
                archives[old_key] = fetch_tarball(*old_key)
            print(f"{name}: fork, upstream's changes to review:", flush=True)
            changed = show_upstream_changes(
                skill["path"], archives[old_key], archives[key]
            )
            if not changed:
                print("  none", flush=True)
            skill["commit"] = commit
            _ = MANIFEST.write_text(json.dumps(manifest, indent=2) + "\n")
            continue

        # Extract beside the skill, so a failed run leaves the old copy whole
        staging = Path(tempfile.mkdtemp(dir=SKILLS, prefix=f".{name}-"))
        try:
            extract_folder(archives[key], PurePosixPath(skill["path"]), staging)
        except BaseException:
            shutil.rmtree(staging)
            raise
        dest = SKILLS / name
        shutil.rmtree(dest, ignore_errors=True)
        staging.chmod(0o755)
        staging.rename(dest)

        link = CLAUDE_SKILLS / name
        if not link.is_symlink():
            link.symlink_to(Path("../../.agents/skills") / name)

        # Saved per skill, so a later failure can't leave a folder and its pin
        # at different commits
        skill["commit"] = commit
        _ = MANIFEST.write_text(json.dumps(manifest, indent=2) + "\n")
        print(f"{name}: {repo}@{commit[:12]}", flush=True)

    # Upstream's files keep upstream's formatting
    ignored = OXFMTRC.read_text()
    missing = [
        name
        for name, skill in manifest.items()
        if not skill.get("fork")
        and f'"universal/agents/home/.agents/skills/{name}/"' not in ignored
    ]
    if missing:
        print(f"\nAdd these to the vendored ignorePatterns in {OXFMTRC.name}:")
        for name in missing:
            print(f'    "universal/agents/home/.agents/skills/{name}/",')

    print("\nReview with: git diff --stat -- home/.agents/skills")


if __name__ == "__main__":
    main()
