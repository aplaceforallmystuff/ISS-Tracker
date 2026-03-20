#!/bin/bash
set -euo pipefail

echo "=== ISS Tracker Backend Deployment ==="

# Pre-flight: verify SSH
echo "Checking SSH connection..."
ssh ionos-vps "id" || { echo "SSH failed. Check connection."; exit 1; }

# Rsync backend to VPS
echo "Syncing backend to VPS..."
rsync -avz --exclude node_modules --exclude .git --exclude 'src/tests' \
  backend/ ionos-vps:/opt/iss-tracker/backend/

# Build and restart Docker container
echo "Building and starting Docker container..."
ssh ionos-vps "cd /opt/iss-tracker/backend && docker compose up -d --build"

# Verify
echo "Verifying deployment..."
sleep 3
ssh ionos-vps "curl -s http://localhost:3847/health" || echo "Health check failed - container may still be starting"

echo "=== Deployment complete ==="
