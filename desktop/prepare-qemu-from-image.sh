#!/usr/bin/env bash
set -euo pipefail

# Pin the public linux/amd64 Velxio image published on its GHCR package page.
image=ghcr.io/davidmonterocrespo24/velxio@sha256:519efe16093017ecdfd51290f1e681e16002756865cbe950e003adcb66c41277
root=$(cd "$(dirname "$0")/.." && pwd)
destination="$root/prebuilt/qemu"
assets=(
    libqemu-xtensa.so libqemu-riscv32.so
    esp32-v3-rom.bin esp32-v3-rom-app.bin esp32c3-rom.bin esp32s3_rev0_rom.bin
)

if (cd "$destination" && for file in "${assets[@]}"; do test -s "$file" || exit 1; done); then
    exit 0
fi

docker pull --platform linux/amd64 "$image"
container=$(docker create --platform linux/amd64 "$image")
temp=$(mktemp -d)
cleanup() {
    docker rm --volumes "$container" >/dev/null
    rm -rf "$temp"
}
trap cleanup EXIT

for file in "${assets[@]}"; do
    docker cp "$container:/app/lib/$file" "$temp/$file"
    test -s "$temp/$file"
done
for file in "${assets[@]}"; do
    if [ ! -s "$destination/$file" ]; then
        install -m 0644 "$temp/$file" "$destination/$file"
    fi
done
