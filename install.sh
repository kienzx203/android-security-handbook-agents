#!/usr/bin/env bash
# Install the Android Security Handbook skills + expert agents for Claude Code / compatible AI
# coding clients that read .claude/skills and .claude/agents.
#
# Usage:
#   ./install.sh                      # install everything to user scope (~/.claude)
#   ./install.sh --scope user         # ~/.claude  (available in every project)
#   ./install.sh --scope project DIR  # DIR/.claude (that project only)
#   ./install.sh --what skills        # skills only (default: all)
#   ./install.sh --what agents        # agents only
#   ./install.sh --dry-run            # show what would be copied
set -euo pipefail

SRC_DIR="$(cd "$(dirname "$0")" && pwd)"
SCOPE="user"
PROJECT_DIR=""
WHAT="all"
DRY=0

while [ $# -gt 0 ]; do
  case "$1" in
    --scope) SCOPE="${2:-}"; shift 2;;
    --project) SCOPE="project"; PROJECT_DIR="${2:-}"; shift 2;;
    --dir) PROJECT_DIR="${2:-}"; shift 2;;
    --what) WHAT="${2:-}"; shift 2;;
    --dry-run) DRY=1; shift;;
    -h|--help) grep -E '^#( |$)' "$0" | sed 's/^# \{0,1\}//'; exit 0;;
    *) if [ "$SCOPE" = "project" ] && [ -z "$PROJECT_DIR" ]; then PROJECT_DIR="$1"; shift;
       else echo "Unknown argument: $1" >&2; exit 2; fi;;
  esac
done

case "$SCOPE" in
  user)    DEST="$HOME/.claude";;
  project) [ -n "$PROJECT_DIR" ] || { echo "project scope needs a directory" >&2; exit 2; }
           DEST="$PROJECT_DIR/.claude";;
  *) echo "scope must be 'user' or 'project'" >&2; exit 2;;
esac

echo "Source : $SRC_DIR/.claude"
echo "Dest   : $DEST"
echo "Scope  : $SCOPE    What: $WHAT    Dry-run: $DRY"

copy() { # $1 = subdir (skills|agents)
  local sub="$1" from="$SRC_DIR/.claude/$1" to="$DEST/$1"
  [ -d "$from" ] || { echo "  (skip, missing: $from)"; return; }
  if [ "$DRY" = "1" ]; then
    echo "  would copy $(find "$from" -maxdepth 1 -mindepth 1 | wc -l) entries -> $to"
  else
    mkdir -p "$to"
    cp -r "$from"/* "$to"/
    echo "  installed $sub -> $to"
  fi
}

case "$WHAT" in
  all)    copy skills; copy agents;;
  skills) copy skills;;
  agents) copy agents;;
  *) echo "what must be all|skills|agents" >&2; exit 2;;
esac

if [ "$DRY" = "0" ]; then
  echo "Done. skills=$(ls "$DEST/skills" 2>/dev/null | grep -c ash- || echo 0)  agents=$(ls "$DEST/agents" 2>/dev/null | grep -c ash- || echo 0)"
  echo "Open a project with your AI client; skills auto-trigger, experts are callable as ash-<nn>-<slug>-expert."
fi
