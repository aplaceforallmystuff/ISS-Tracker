#!/bin/bash
set -euo pipefail

echo "=== ISS Mission Control — Frontend Deployment ==="

# Build
echo "Building frontend..."
cd frontend
npm run build

# Deploy
echo "Deploying to VPS..."
rsync -avz --delete dist/ ionos-vps:/var/www/iss.jimchristian.net/

echo "=== Deployed to https://iss.jimchristian.net ==="
