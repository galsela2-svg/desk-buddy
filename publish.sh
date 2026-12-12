#!/usr/bin/env bash
# Rebuilds docs/ and publishes it: commits to main and mirrors docs/ to the gh-pages branch.
set -euo pipefail
cd "$(dirname "$0")"
./build.sh "${1:-/mnt/project-files}"
git add -A
git -c user.name="Claude" -c user.email="noreply@anthropic.com" commit -qm "Update app" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" || echo "no changes on main"
TREE=$(git rev-parse HEAD:docs)
SHA=$(git -c user.name="Claude" -c user.email="noreply@anthropic.com" commit-tree "$TREE" -m "Publish app")
git -c push.negotiate=false push -q origin HEAD:main
git -c push.negotiate=false push -q --force origin "$SHA:refs/heads/gh-pages"
echo "published"
