#!/bin/bash
set -euo pipefail

echo "=== Deploying nginx config for iss.jimchristian.net ==="

# Copy config
rsync -avz infra/nginx/iss.jimchristian.net ionos-vps:/etc/nginx/sites-available/

# Enable site
ssh ionos-vps "sudo ln -sf /etc/nginx/sites-available/iss.jimchristian.net /etc/nginx/sites-enabled/"

# Test and reload
ssh ionos-vps "sudo nginx -t && sudo systemctl reload nginx"

echo "=== nginx config deployed ==="
