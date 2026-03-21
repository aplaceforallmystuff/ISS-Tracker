#!/bin/bash
set -euo pipefail

# Guard: refuse to deploy with uncommitted changes
if [ -n "$(git status --porcelain -- src/)" ]; then
  echo "ERROR: Uncommitted changes in src/. Commit before deploying."
  echo "  (This prevents deploying partial content from a stale working tree)"
  git status --short -- src/
  exit 1
fi

echo "=== ISS Mission Control — Frontend Deployment ==="

# Build
echo "Building frontend..."
cd frontend
npm run build

# Deploy
echo "Deploying to VPS..."
rsync -avz --delete dist/ ionos-vps:/var/www/iss.jimchristian.net/

echo "=== Deployed to https://iss.jimchristian.net ==="
