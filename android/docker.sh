#!/usr/bin/env bash
# Builds the Android app with Docker, nothing gets installed:
#
#   GAME_SERVER=http://192.168.1.20:8480/ android/docker.sh
#
# The result is app/multi-flight-VERSION.apk. The signing key lies in ~/.config/multi-flight (or in KEYS) and is made
# on the first run. Keep a copy of that folder: a phone only takes an update that was signed with the same key.
set -euo pipefail
cd "$(dirname "$0")/.."
KEYS=${KEYS:-$HOME/.config/multi-flight}
if [ ! -f "$KEYS/app.keystore" ]; then
  mkdir -p "$KEYS"; chmod 700 "$KEYS"
  docker build -q -f android/Dockerfile --target tools -t multi-flight-tools:local . >/dev/null
  docker run --rm --network none --user "$(id -u):$(id -g)" -v "$KEYS:/keys" -v "$PWD/android:/app/android:ro" -e KEYSTORE=/keys/app.keystore multi-flight-tools:local /app/android/build.sh key
fi
docker build -f android/Dockerfile --output app --build-arg GAME_SERVER="${GAME_SERVER:-}" --secret id=key,src="$KEYS/app.keystore" --secret id=password,src="$KEYS/app.keystore.password" .
ls -l app/*.apk
