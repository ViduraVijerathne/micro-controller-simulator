#!/usr/bin/env bash
set -euo pipefail

# Pin each architecture's public image from Velxio's GHCR package.
architecture=${1:-amd64}
case "$architecture" in
    amd64) digest=519efe16093017ecdfd51290f1e681e16002756865cbe950e003adcb66c41277 ;;
    arm64) digest=53cbe3daf8e7f26414101eb2cbd5e34a98ecabe16e5cf10da1a9f2822438b7de ;;
    *) echo "Unsupported QEMU asset architecture: $architecture" >&2; exit 2 ;;
esac
image=ghcr.io/davidmonterocrespo24/velxio@sha256:$digest
root=$(cd "$(dirname "$0")/.." && pwd)
destination="$root/prebuilt/qemu"
assets=(
    libqemu-xtensa.so libqemu-riscv32.so
    esp32-v3-rom.bin esp32-v3-rom-app.bin esp32c3-rom.bin esp32s3_rev0_rom.bin
)

if (cd "$destination" && for file in "${assets[@]}"; do test -s "$file" || exit 1; done); then
    exit 0
fi

docker pull --platform "linux/$architecture" "$image"
container=$(docker create --platform "linux/$architecture" "$image")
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
