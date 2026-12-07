#!/usr/bin/env bash
# Restart Crowd Pleasers on the Pi, then wait until it is healthy.
#
#   deploy/restart.sh            restart, picking up any change to deploy/.env or compose.yaml
#   deploy/restart.sh --update   git pull, rebuild the image, then restart
#
# Works from any folder. Data is never touched: it lives in DATA_ROOT on the Pi.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
cd "$here"
container=crowd-pleasers

case "${1:-}" in
  "") ;;
  --update)
    echo "Pulling the latest code…"
    git -C .. pull --ff-only
    # The image keeps the commit it was built from: every event in the usage
    # log records it as the build (compose.yaml, build args).
    APP_VERSION="$(git -C .. rev-parse --short HEAD)"
    export APP_VERSION
    echo "Building the image at $APP_VERSION (several minutes on a Pi)…"
    docker compose build
    ;;
  -h | --help)
    sed -n '2,7p' "$here/restart.sh" | sed 's/^# \{0,1\}//'
    exit 0
    ;;
  *)
    echo "Unknown option: $1 (try --help)" >&2
    exit 2
    ;;
esac

echo "Restarting $container…"
# Recreating (rather than `docker compose restart`) also applies changed settings
# and a newly built image.
docker compose up -d --no-deps --force-recreate "$container"

echo -n "Waiting for it to be healthy"
for _ in $(seq 1 45); do
  status=$(docker inspect -f '{{.State.Health.Status}}' "$container" 2>/dev/null || echo missing)
  case "$status" in
    healthy)
      echo " done."
      docker compose up -d # make sure the tunnel is running too
      docker compose ps
      exit 0
      ;;
    unhealthy | missing)
      break
      ;;
  esac
  echo -n "."
  sleep 2
done

echo
echo "$container is not healthy (status: ${status}). Its recent log:" >&2
docker compose logs --tail 40 "$container" >&2
exit 1
