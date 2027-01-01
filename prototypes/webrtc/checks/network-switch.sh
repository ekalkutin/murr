#!/usr/bin/env bash
# Moves a container with a browser from one Docker network to another while
# the agent is answering, using the browser and libraries of the host. Same as leaving Wi-Fi for LTE: new address, new NAT.
set -euo pipefail

readonly url=${1:?Usage: network-switch.sh url}
readonly name=murr-switch
readonly browsers=$HOME/.cache/ms-playwright
node=$(readlink -f "$(command -v node)")
readonly node
repo=$(git rev-parse --show-toplevel)
readonly repo

cleanup() {
  docker rm -f "$name" >/dev/null 2>&1 || true
  docker network rm "$name-wifi" "$name-lte" >/dev/null 2>&1 || true
}
trap cleanup EXIT
cleanup

docker network create "$name-wifi" >/dev/null
docker network create "$name-lte" >/dev/null
docker run -d --init --ipc=host --name "$name" --network "$name-wifi" \
  -v /usr:/usr:ro -v /usr/lib:/lib:ro -v /usr/lib64:/lib64:ro \
  -v /etc/fonts:/etc/fonts:ro -v "$browsers:$browsers:ro" \
  -v "$node:/node:ro" -v "$repo:$repo:ro" -w "$repo/prototypes/webrtc" \
  -e PLAYWRIGHT_BROWSERS_PATH="$browsers" --entrypoint /node node:26-alpine \
  checks/browser.ts --url "$url" --megabytes 20 \
  --switch 'touch /tmp/ready; until [ -e /tmp/switched ]; do sleep 0.1; done' \
  >/dev/null

until docker exec "$name" test -e /tmp/ready 2>/dev/null; do
  if [[ $(docker inspect -f '{{.State.Running}}' "$name") != true ]]; then
    docker logs "$name"
    exit 1
  fi
  sleep 0.2
done
docker network disconnect "$name-wifi" "$name"
docker network connect "$name-lte" "$name"
docker exec "$name" touch /tmp/switched

code=$(docker wait "$name")
docker logs "$name"
exit "$code"
