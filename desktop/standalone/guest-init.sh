#!/bin/bash
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
mountpoint -q /proc || mount -t proc proc /proc
mountpoint -q /sys || mount -t sysfs sysfs /sys
mountpoint -q /dev || mount -t devtmpfs devtmpfs /dev
mkdir -p /run /dev/shm /dev/pts /app/data /root/Arduino /var/lib/velxio-build /var/cache/ccache
mountpoint -q /run || mount -t tmpfs tmpfs /run
mountpoint -q /dev/shm || mount -t tmpfs tmpfs /dev/shm
mountpoint -q /dev/pts || mount -t devpts devpts /dev/pts
ip link set lo up
modprobe vmw_vsock_virtio_transport
source /opt/wellassa/runtime-env.sh
cd /app

# PID 1 remains responsible for reaping children and shutting down the disk.
shutdown_guest() {
    trap - TERM INT
    kill -TERM "$bridge_pid" "$runtime_pid" 2>/dev/null || true
    wait "$bridge_pid" "$runtime_pid" 2>/dev/null || true
    sync
    poweroff -f
}
python /opt/wellassa/vsock.py &
bridge_pid=$!
/app/entrypoint.sh &
runtime_pid=$!
trap shutdown_guest TERM INT
wait -n "$bridge_pid" "$runtime_pid" || true
shutdown_guest
