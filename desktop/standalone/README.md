# Apple Silicon standalone edition

This build contains the Electron IDE, a Linux ARM64 guest with the build tools and ESP32 QEMU engine, and the macOS VM launcher. The macOS launcher uses Apple's Virtualization Framework. Docker is used on the Linux build machine to prepare the guest. The installed app needs macOS 13 or newer on Apple Silicon and uses no Docker command or runtime download.

The first launch expands the bundled disk in the application's local data directory. The app stores projects and toolchain state locally. The guest has no network card. The IDE connects over a Unix socket and virtio-vsock through a loopback HTTP endpoint.

The macOS package contains the pinned vfkit executable and its Apache license. The Linux image contains the upstream emulators, tools and license material. For this development distribution, GitHub Release assets may contain numbered parts of one disk image. Check the SHA256 manifest and concatenate the parts before opening the DMG.

The Linux workflow checks ESP32-S3 Blink with container networking disabled before packaging. A real Apple Silicon Mac is needed for the first-launch VM acceptance check when the hosted ARM64 runner lacks nested virtualization.
