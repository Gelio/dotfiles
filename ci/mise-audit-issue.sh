#!/usr/bin/env bash
# Keeps one open issue, labelled mise-audit, in step with the weekly
# `mise audit`: opens it when there are findings, updates it and comments
# when they change (a comment notifies, an edit doesn't), and closes it when
# there are none.
#
# usage: mise-audit-issue.sh report.json
# Needs GH_TOKEN with issues: write, and GITHUB_REPOSITORY.
set -euo pipefail

report="$1"
repo="$GITHUB_REPOSITORY"
label=mise-audit
run_url="${GITHUB_SERVER_URL:-https://github.com}/$repo/actions/runs/${GITHUB_RUN_ID:-}"

body="$("$(dirname -- "${BASH_SOURCE[0]}")/mise-audit-render.sh" "$report")"
fingerprint="$(head -1 <<<"$body")"
count="$(jq '.vulnerabilities | length' "$report")"

issue="$(gh issue list --repo "$repo" --label "$label" --state open --limit 1 --json number --jq '.[0].number // empty')"

if [[ "$count" -eq 0 ]]; then
  if [[ -n "$issue" ]]; then
    gh issue close "$issue" --repo "$repo" --comment "The [latest audit]($run_url) found no known vulnerabilities."
    echo "Closed #$issue"
  else
    echo "No findings and no open issue"
  fi
  exit 0
fi

body_file="$(mktemp)"
printf '%s\n' "$body" >"$body_file"

if [[ -z "$issue" ]]; then
  gh label create "$label" --repo "$repo" --color d93f0b \
    --description "Findings of the weekly mise audit" --force >/dev/null
  gh issue create --repo "$repo" --label "$label" \
    --title "mise audit: known vulnerabilities in installed tools" --body-file "$body_file"
  exit 0
fi

old_fingerprint="$(gh issue view "$issue" --repo "$repo" --json body --jq '.body | split("\n")[0]')"
if [[ "$old_fingerprint" == "$fingerprint" ]]; then
  echo "#$issue already lists these findings"
  exit 0
fi
# Comment before the edit stores the new fingerprint, so a failed comment is
# posted again by the next run instead of never
gh issue comment "$issue" --repo "$repo" --body "The findings changed in the [latest audit]($run_url). The description above lists them now."
gh issue edit "$issue" --repo "$repo" --body-file "$body_file"
echo "Updated #$issue"
