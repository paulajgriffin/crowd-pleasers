#!/usr/bin/env bash
# Update the Pi's copy of Crowd Pleasers: pull the latest code from GitHub,
# rebuild the image, restart, and wait until the app is healthy. Run it on the Pi:
#
#   ~/crowd-pleasers/deploy/update.sh
#
# The same as `restart.sh --update`. It is here so that every app on the Pi
# updates with deploy/update.sh.
set -euo pipefail

exec "$(cd "$(dirname "$0")" && pwd)/restart.sh" --update
