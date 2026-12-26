#!/usr/bin/env bash
#
# init-worktree.sh — initialize an existing git worktree.
#
# Env files are gitignored, so a freshly-created worktree starts without them
# and without installed dependencies. Run this from inside the worktree to:
#   1. Copy the .env* files (recursively, preserving relative paths) from the
#      main worktree into this one. Tracked *.example files and .env.test* are
#      left out: each worktree gets a generated .env.test instead. .env.dev is
#      too: it named a hosted development project, which is no longer used.
#   2. Give the worktree its own ports, development database and test database
#      (scripts/configure-worktree.mjs). `bun run db:up` starts the first.
#   3. Install the worker's browser once for all worktrees, in the shared git
#      directory (scripts/install-lightpanda.sh).
#   4. Install dependencies for the whole monorepo and compile the API spec that
#      the contract tests read.
#
# Running it again copies the env files afresh and keeps the same ports.
#
# Usage:
#   scripts/init-worktree.sh [source-repo]
#
# Arguments:
#   source-repo  Repo to copy .env* files from. Defaults to the main worktree
#                (the first entry reported by `git worktree list`).
#
# Examples:
#   scripts/init-worktree.sh
#   scripts/init-worktree.sh /Users/me/ws/cosmic-dolphin
#
set -euo pipefail

TARGET_ROOT="$(git rev-parse --show-toplevel)"

# Default source = the main worktree (first line of `git worktree list`).
DEFAULT_SOURCE="$(git worktree list --porcelain | awk '/^worktree /{print $2; exit}')"
SOURCE_ROOT="${1:-$DEFAULT_SOURCE}"

# Normalize to absolute paths.
SOURCE_ROOT="$(cd "$SOURCE_ROOT" && pwd)"
TARGET_ROOT="$(cd "$TARGET_ROOT" && pwd)"

echo "Source repo: $SOURCE_ROOT"
echo "Target repo: $TARGET_ROOT"
echo

if [[ "$SOURCE_ROOT" == "$TARGET_ROOT" ]]; then
  echo "Source and target are the same repo — skipping .env* copy." >&2
else
  echo "Copying .env* files..."
  copied=0
  while IFS= read -r -d '' env_file; do
    rel_path="${env_file#"$SOURCE_ROOT"/}"
    dest="${TARGET_ROOT}/${rel_path}"
    mkdir -p "$(dirname "$dest")"
    cp -p "$env_file" "$dest"
    echo "  + $rel_path"
    copied=$((copied + 1))
  done < <(
    find "$SOURCE_ROOT" \
      \( -name node_modules -o -name .git -o -name .worktrees -o -name dist -o -name .next -o -name .turbo \) -prune -o \
      -type f -name '.env*' ! -name '*.example' ! -name '.env.test*' ! -name '.env.dev' -print0
  )
  echo "Copied ${copied} .env* file(s)."
fi

LIGHTPANDA="$(git rev-parse --path-format=absolute --git-common-dir)/lightpanda-$(sh "$TARGET_ROOT/scripts/install-lightpanda.sh" --version)"

echo
node "$TARGET_ROOT/scripts/configure-worktree.mjs" "$TARGET_ROOT" "$LIGHTPANDA"

echo
echo "Installing the worker's browser..."
# API, web and tests run without it, so being offline must not stop the setup.
sh "$TARGET_ROOT/scripts/install-lightpanda.sh" "$LIGHTPANDA" ||
  echo "Lightpanda was not installed, so the worker will not start. Run 'bun run worktree' again to retry." >&2

echo
echo "Installing dependencies (bun install)..."
cd "$TARGET_ROOT"
bun install
bun run apispec:compile

echo
echo "Worktree initialized: $TARGET_ROOT"
echo "Start its database and sign-in with: bun run db:up"
