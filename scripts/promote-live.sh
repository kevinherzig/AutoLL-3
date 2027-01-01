#!/usr/bin/env bash
# Move the annotated tag `live` to a site-ll commit. nas1 deploys whatever
# commit that tag names. Publishing site-ll does not move this tag.
#
#   bash scripts/promote-live.sh <site-ll-sha> "<Kevin's exact approval words>"
#   bash scripts/promote-live.sh --rollback ["<approval>"]
#   bash scripts/promote-live.sh --rollback <site-ll-sha> "<approval>"
#   bash scripts/promote-live.sh --dry-run ...
#
# --dry-run prints the move and does not create, move, or push the tag.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"

dry=0
rollback=0
sha=""
approval=""

usage() {
  echo "usage: bash scripts/promote-live.sh [--dry-run] <site-ll-sha> \"<approval>\"" >&2
  echo "       bash scripts/promote-live.sh [--dry-run] --rollback [<site-ll-sha>] \"<approval>\"" >&2
  exit 2
}

while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) dry=1 ;;
    --rollback) rollback=1 ;;
    --) shift; break ;;
    -*) usage ;;
    *)
      if [ "$rollback" -eq 1 ] && [ -z "$sha" ] && [[ "$1" =~ ^[0-9a-fA-F]{7,40}$ ]]; then
        sha=$1
      elif [ -z "$approval" ] && { [ "$rollback" -eq 1 ] || [ -n "$sha" ]; }; then
        approval=$1
      elif [ -z "$sha" ]; then
        sha=$1
      else
        usage
      fi
      ;;
  esac
  shift
done

if [ -z "$approval" ]; then
  echo "refusing to move live without Kevin's approval words" >&2
  exit 2
fi

git fetch origin site-ll --tags >/dev/null

previous=none
if git rev-parse -q --verify refs/tags/live >/dev/null; then
  previous=$(git rev-parse 'refs/tags/live^{commit}')
fi

if [ "$rollback" -eq 1 ] && [ -z "$sha" ]; then
  if [ "$previous" = none ]; then
    echo "live does not exist, so there is no previous target to roll back to" >&2
    exit 1
  fi
  message=$(git tag -l --format='%(contents)' live)
  sha=$(printf '%s\n' "$message" | sed -n 's/^previous: //p' | tail -n 1)
  if [ -z "$sha" ] || [ "$sha" = none ]; then
    echo "the live tag message does not name a previous site-ll commit" >&2
    exit 1
  fi
fi

if [ -z "$sha" ]; then
  usage
fi

if ! git rev-parse -q --verify "$sha^{commit}" >/dev/null; then
  git fetch origin "$sha" >/dev/null 2>&1 || true
fi
if ! full=$(git rev-parse -q --verify "$sha^{commit}"); then
  echo "$sha is not a commit in this repository" >&2
  exit 1
fi

if ! git merge-base --is-ancestor "$full" origin/site-ll; then
  echo "$full is not reachable from origin/site-ll" >&2
  exit 1
fi

for file in autoll3-release.json autoll3-files.sha256; do
  if ! git cat-file -e "$full:$file" 2>/dev/null; then
    echo "$full does not contain $file" >&2
    exit 1
  fi
done

source_rev=$(git show "$full:autoll3-release.json" | sed -n 's/.*"sourceRevision": "\([^"]*\)".*/\1/p')
if [ -z "$source_rev" ]; then
  echo "$full:autoll3-release.json has no sourceRevision" >&2
  exit 1
fi

echo "live currently: $previous"
echo "live would point at: $full"
echo "sourceRevision: $source_rev"
echo "approval: $approval"

if [ "$previous" = "$full" ]; then
  echo "no-op: live already points at $full"
  exit 0
fi

if [ "$dry" -eq 1 ]; then
  echo "dry-run: tag live was not moved"
  exit 0
fi

when=$(date -u +%Y-%m-%dT%H:%M:%SZ)
git tag -a -f live "$full" -m "$(cat <<EOF
Live site for https://ll.herzig.net.

approval: $approval
time: $when
site-ll: $full
sourceRevision: $source_rev
previous: $previous
EOF
)"
git push --force origin refs/tags/live
echo "moved live to $full"
