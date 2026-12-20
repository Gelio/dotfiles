#!/usr/bin/env bash
# Turns the JSON of `mise audit --json` into the Markdown of the weekly audit
# issue: a table of the advisories, then the tools mise couldn't check. The
# first line is a comment with a fingerprint of the findings, so the issue is
# only updated when they change.
#
# usage: mise-audit-render.sh report.json
set -euo pipefail

report="$1"

# Paths as mise reports them, for ~/.config/mise linked to the repo's config
# and for the repo root, rewritten relative to the repo
config_dir="$HOME/.config/mise/"
repo_root="$(git rev-parse --show-toplevel)/"

fingerprint="$(jq -r '[.vulnerabilities[] | "\(.tool)@\(.version) \(.id)"] | unique | join("\n")' "$report" |
  sha256sum | cut -d' ' -f1)"
echo "<!-- mise-audit fingerprint: $fingerprint -->"

jq -r --arg config "$config_dir" --arg root "$repo_root" '
  def where: (.source.path // "")
    | if startswith($config) then "universal/mise/config/" + .[($config | length):]
      elif startswith($root) then .[($root | length):]
      else . end;
  def cell: tostring | gsub("\\|"; "\\|") | gsub("\n"; " ");

  (.vulnerabilities | length) as $count
  | if $count == 0 then
      "`mise audit` found no known vulnerabilities in the tools this repo installs."
    else
      "`mise audit` found \($count) known \(if $count == 1 then "vulnerability" else "vulnerabilities" end) in the tools this repo installs. `latest` is the version a fresh install gets today, so a machine that hasn'"'"'t run `mise upgrade` may run an older one.\n",
      "| Tool | Version | Advisory | Severity | Fixed in | Declared in | Summary |",
      "| --- | --- | --- | --- | --- | --- | --- |",
      (.vulnerabilities
        | sort_by(.tool, .version, .id)[]
        | "| `\(.tool)` | \(.version) | [\(.id)](\(.url)) | \(.severity // "unrated") | \(if (.fixed | length) > 0 then (.fixed | join(", ")) else "no fix yet" end) | `\(where)` | \(.summary | cell) |"),
      "",
      "Upgrade with `mise upgrade --vulnerable`. Rows with no fix yet need nothing until a release fixes them."
    end,
  (if (.unchecked | length) > 0 then
    "",
    "<details><summary>\(.unchecked | length) not checked: no advisory source</summary>\n",
    (.unchecked | sort_by(.tool)[] | "- `\(.tool)@\(.version)` in `\(where)`"),
    "\n</details>"
  else empty end)
' "$report"
