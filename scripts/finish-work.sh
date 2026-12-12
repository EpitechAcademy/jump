#!/usr/bin/env bash
# Open the pull request for the current branch, carrying the link the Work item
# guard requires.
#
# Usage:
#   scripts/finish-work.sh
#   scripts/finish-work.sh --base dev --body-file .ship/pr-body.md --ready
#
# Options:
#   --base B         target branch, defaults to dev
#   --title-file F   defaults to .ship/pr-title.txt, then to the issue's own title
#   --body-file F    defaults to .ship/pr-body.md
#   --ready          open ready for review instead of as a draft
#
# The Closes line is the point of this script. It reads the issue number off the
# branch name and guarantees the body links it, so the one step that used to be
# remembered by hand stops being remembered at all.
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=scripts/work-item-lib.sh
. "$SCRIPT_DIR/work-item-lib.sh"

# shellcheck source=scripts/repo-lib.sh
. "$SCRIPT_DIR/repo-lib.sh"
REPO="$JUMP_REPO"
ROOT=$(git rev-parse --show-toplevel)

BASE="dev"; TITLE_FILE=""; BODY_FILE=""; DRAFT="--draft"

while [ $# -gt 0 ]; do
  case "$1" in
    --base)       BASE="${2:-}"; shift 2 ;;
    --title-file) TITLE_FILE="${2:-}"; shift 2 ;;
    --body-file)  BODY_FILE="${2:-}"; shift 2 ;;
    --ready)      DRAFT=""; shift ;;
    -h|--help)  work_item_usage "$0"; exit 0 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

die() { echo "error: $1" >&2; exit 1; }

BRANCH=$(git rev-parse --abbrev-ref HEAD)
work_item_branch_ok "$BRANCH" || die "branch '$BRANCH' carries no issue number. Rename it: git branch -m ${BRANCH%%/*}/<issue>-slug"
ISSUE=$(work_item_issue "$BRANCH")

[ -n "$TITLE_FILE" ] || TITLE_FILE="$ROOT/.ship/pr-title.txt"
[ -n "$BODY_FILE" ] || BODY_FILE="$ROOT/.ship/pr-body.md"

if [ -f "$TITLE_FILE" ]; then
  TITLE=$(head -1 "$TITLE_FILE")
else
  TITLE=$(gh issue view "$ISSUE" --repo "$REPO" --json title -q .title)
  echo "no $TITLE_FILE, using the issue title: $TITLE"
fi

if [ ! -f "$BODY_FILE" ]; then
  mkdir -p "$(dirname "$BODY_FILE")"
  printf '## Context\n\nCloses #%s\n' "$ISSUE" > "$BODY_FILE"
  echo "no body file, wrote a minimal one to $BODY_FILE"
fi

# The linking keyword. GitHub accepts several; CONTRIBUTING.md asks for Closes, so
# that is what gets added when none is there.
if ! grep -qiE "(clos(e|es|ed)|fix(e[sd])?|resolv(e|es|ed))[[:space:]]*:?[[:space:]]*#${ISSUE}([^0-9]|$)" "$BODY_FILE"; then
  if grep -qE '^##[[:space:]]+Context[[:space:]]*$' "$BODY_FILE"; then
    # Land it right under the existing Context heading, where a reviewer looks.
    awk -v issue="$ISSUE" '
      { print }
      !done && /^##[[:space:]]+Context[[:space:]]*$/ { print ""; print "Closes #" issue; done = 1 }
    ' "$BODY_FILE" > "$BODY_FILE.tmp" && mv "$BODY_FILE.tmp" "$BODY_FILE"
  else
    printf '## Context\n\nCloses #%s\n\n%s' "$ISSUE" "$(cat "$BODY_FILE")" > "$BODY_FILE.tmp"
    mv "$BODY_FILE.tmp" "$BODY_FILE"
  fi
  echo "added 'Closes #$ISSUE' to $BODY_FILE"
fi

# The pull request template only auto-fills a pull request opened in the browser,
# and every one here is opened from a terminal. Without this, the Definition of
# Done would be a file nobody ever sees, which is how it ended up unread in
# CONTRIBUTING.md in the first place.
TEMPLATE="$ROOT/.github/pull_request_template.md"
if [ -f "$TEMPLATE" ] && ! grep -qiE '^#+[[:space:]]+definition of done' "$BODY_FILE"; then
  {
    printf '\n'
    # The template wraps its own authoring instructions in HTML comments
    # (the "delete non-applicable items" note, and the trailing "Process
    # exception" section, guarded for the no-issue label). Exiting at the
    # first `<!--` used to drop everything after it, checklist included -
    # this skips comment lines instead of stopping at them, which is also
    # what makes the trailing comment's "## Process exception" text never
    # leak into the Definition of Done section: it stays inside a comment
    # that gets skipped, not printed.
    awk '
      /^##[[:space:]]+Definition of Done/ { found = 1 }
      !found { next }
      in_comment { if ($0 ~ /-->/) in_comment = 0; next }
      /<!--/ { if ($0 !~ /-->/) in_comment = 1; next }
      { print }
    ' "$TEMPLATE"
  } >> "$BODY_FILE"
  echo "appended the Definition of Done from $TEMPLATE"
fi

# Unconditionally, and not only when there is no upstream yet. `gh pr create`
# opens the pull request against whatever the remote already has, so a branch
# pushed earlier in the day would ship one missing its last commits, with nothing
# saying so. Pushing an already-pushed branch is a no-op.
git push -u origin "$BRANCH"

# `--head` named, never inferred: gh reads the head's owner off the `origin`
# URL, and a clone made before the organisation's rename still names the old
# one, which GraphQL cannot resolve (`Head sha can't be blank`, #579).
# shellcheck disable=SC2086
url=$(gh pr create --repo "$REPO" --base "$BASE" --head "$BRANCH" $DRAFT \
  --title "$TITLE" --body-file "$BODY_FILE")
echo "$url"

# Hand the number over rather than letting the guard look it up: a freshly created
# pull request is exactly the case where a lookup can come back empty, and a guard
# that quietly checks less than it says is worse than one that fails.
pr_number=$(printf '%s' "$url" | grep -oE '[0-9]+$')

echo
echo "Verifying the same way CI will:"
bash "$SCRIPT_DIR/check-work-item.sh" --base "$BASE" --pr "$pr_number"

# Step 8 of .github/CONTRIBUTING.md. Printed rather than run: the review belongs
# in an independent session that did not write the diff.
cat <<MSG

Pull request: $url

Self-review belongs in a FRESH session (never in this authoring session):
  /review $pr_number

Agents: your task on this branch is complete. Stop here and return the PR URL.
MSG
