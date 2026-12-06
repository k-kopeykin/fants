#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -f .env ]; then
  echo "Нет .env — скопируй .env.example и заполни DOMAIN, FANTY_PIN, FANTY_SECRET"
  exit 1
fi

git pull --ff-only
docker compose up -d --build
docker image prune -f
docker compose ps