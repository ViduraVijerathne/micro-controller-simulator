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
modprobe virtio_net
for _ in {1..50}; do [ -e /sys/class/net/eth0 ] && break; sleep .2; done
ip link set eth0 up
ip address add 10.0.2.15/24 dev eth0
# No default route or DNS; QEMU restrict=on also blocks egress.
source /opt/wellassa/runtime-env.sh
# A direct kernel boot does not get Docker's HOME=/root environment.
# Arduino CLI otherwise resolves its offline toolchain to /.arduino15.
export HOME=/root USER=root LOGNAME=root
export ARDUINO_DIRECTORIES_DATA=/root/.arduino15
export ARDUINO_DIRECTORIES_USER=/root/Arduino
test -d "$ARDUINO_DIRECTORIES_DATA/packages/arduino/hardware/avr"
cd /app
shutdown_guest() {
    trap - TERM INT
    kill -TERM -- "-$runtime_pid" 2>/dev/null || true
    kill -TERM "$serial_pid" 2>/dev/null || true
    sleep 2
    sync
    poweroff -f
}
setsid /app/entrypoint.sh &
runtime_pid=$!
(
    stty -F /dev/ttyS1 115200 raw -echo
    while IFS= read -r command; do
        if [[ "$command" == shutdown ]]; then kill -TERM 1; break; fi
    done < /dev/ttyS1
) &
serial_pid=$!
trap shutdown_guest TERM INT
wait "$runtime_pid" || true
shutdown_guest
