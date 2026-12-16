#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
cd "$root"
output=${1:?Pass an output directory}
mkdir -p "$output"
output=$(cd "$output" && pwd)
image=wellassarobotic-ide-offline:local
temp=$(mktemp -d)
container=
cleanup() {
    if [ -n "$container" ]; then docker rm -f -v "$container" >/dev/null || true; fi
    sudo rm -rf "$temp"
}
trap cleanup EXIT
mkdir "$temp/fs"

# Install the native ARM64 guest kernel in the same distro as the tested runtime.
docker image inspect "$image" --format '{{json .Config.Env}}' | python3 -c '
import json, shlex, sys
for value in json.load(sys.stdin):
    name, sep, data = value.partition("=")
    if sep and name.isidentifier():
        print("export " + name + "=" + shlex.quote(data))
' > "$temp/runtime-env.sh"
container=$(docker create --entrypoint /bin/sh "$image" -ec \
    'apt-get update; DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends linux-image-cloud-arm64 initramfs-tools kmod iproute2 systemd-sysv; apt-get clean; rm -rf /var/lib/apt/lists/*')
docker start -a "$container"
docker export "$container" | sudo tar --numeric-owner -xf - -C "$temp/fs"
# Docker export excludes declared volumes, including the offline Arduino cores.
sudo mkdir -p "$temp/fs/root/.arduino15"
docker cp "$container:/root/.arduino15/." - | sudo tar --numeric-owner -xf - -C "$temp/fs/root/.arduino15"
docker rm -v "$container" >/dev/null
container=
docker image rm "$image" >/dev/null
sudo test -d "$temp/fs/root/.arduino15/packages/arduino/hardware/avr"

sudo install -d "$temp/fs/opt/wellassa"
sudo install -m 0755 desktop/standalone/guest-init.sh "$temp/fs/opt/wellassa/guest-init"
sudo install -m 0644 desktop/standalone/vsock.py "$temp/fs/opt/wellassa/vsock.py"
sudo install -m 0644 "$temp/runtime-env.sh" "$temp/fs/opt/wellassa/runtime-env.sh"
sudo find "$temp/fs/boot" -maxdepth 1 -name 'vmlinuz-*' -type f -print | sort -V | tail -n 1 > "$temp/kernel-path"
kernel=$(cat "$temp/kernel-path")
test -n "$kernel"
version=${kernel##*/vmlinuz-}
sudo cp "$temp/fs/boot/initrd.img-$version" "$output/initrd"
sudo chmod 0644 "$output/initrd"
if sudo gzip -t "$kernel" 2>/dev/null; then
    sudo gzip -dc "$kernel" > "$output/kernel"
elif sudo zstd -tq "$kernel" 2>/dev/null; then
    sudo zstd -dc "$kernel" > "$output/kernel"
else
    sudo cat "$kernel" > "$output/kernel"
fi
# Apple VZ direct boot requires an uncompressed ARM64 Image.
python3 - "$output/kernel" <<'PY'
import pathlib, sys
with pathlib.Path(sys.argv[1]).open('rb') as f:
    assert f.read(60)[56:60] == b'ARM\x64', 'Expected an uncompressed ARM64 kernel'
PY
sudo rm -f "$temp/fs/boot/vmlinuz-$version" "$temp/fs/boot/initrd.img-$version"
bytes=$(sudo du -sm "$temp/fs" | awk '{print $1 + 3072}')
disk="$temp/guest.img"
truncate -s "${bytes}M" "$disk"
sudo mke2fs -q -t ext4 -F -m 0 -d "$temp/fs" "$disk"
pigz -1 -c "$disk" > "$output/guest.img.gz"
printf '%s\n' '{"version":1,"arch":"arm64"}' > "$output/manifest.json"
