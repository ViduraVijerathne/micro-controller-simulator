#!/usr/bin/env bash
set -euo pipefail

image=wellassarobotic-ide-offline:local
script_dir=$(cd "$(dirname "$0")" && pwd)
container=$(docker run --detach --pull=never --network none "$image")
cleanup() { docker rm --force --volumes "$container" >/dev/null; }
trap cleanup EXIT

if ! docker exec -i "$container" python - < "$script_dir/smoke.py"; then
    docker logs --tail 40 "$container" >&2
    exit 1
fi
