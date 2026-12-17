#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."

ha_image=ghcr.io/home-assistant/home-assistant:2026.12.1
node_image=node:24.22.3-bookworm-slim
test -d node_modules || { echo 'Run npm ci --ignore-scripts first.' >&2; exit 1; }
docker pull "$ha_image"
docker pull "$node_image"

name="harvest-ha-proof-$(node -p 'require("node:crypto").randomBytes(6).toString("hex")')"
cleanup() {
  docker rm -fv "$name-bridge" "$name-ha" >/dev/null 2>&1 || true
  docker network rm "$name" >/dev/null 2>&1 || true
  docker volume rm "$name" "$name-config" >/dev/null 2>&1 || true
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Neither the HA API nor HAP is exposed on the host. Both containers use
# the same network namespace for mDNS and HAP, on an internal network.
docker network create --internal "$name" >/dev/null
docker volume create "$name" >/dev/null
docker volume create "$name-config" >/dev/null
docker run --rm -i --network none -v "$name-config:/config" "$node_image" \
  sh -c 'umask 077; cat > /config/configuration.yaml' <<'YAML'
homeassistant:
  name: Harvest Proof
  unit_system: metric
  time_zone: UTC
frontend:
api:
config:
zeroconf:
YAML
docker run -d --name "$name-ha" --network "$name" \
  -v "$name-config:/config" -v "$name:/proof" \
  -v "$PWD/scripts/ha-proof:/driver:ro" "$ha_image" >/dev/null
docker run -d --name "$name-bridge" --network "container:$name-ha" \
  -v "$PWD:/repo:ro" -v "$name:/proof" -w /repo "$node_image" \
  node scripts/ha-proof/bridge.mjs >/dev/null

if ! docker exec "$name-ha" python /driver/observe.py; then
  docker logs "$name-bridge" 2>&1 | awk '/^\{"time":.*"event":/ { print }' >&2
  exit 1
fi
