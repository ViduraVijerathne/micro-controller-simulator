# Windows x64 standalone edition

Target: 64-bit Windows 10/11 on Intel or AMD processors. The installer contains Electron, a Windows QEMU executable, a bootable Linux amd64 guest, compiler and emulation tools. Docker is used only by CI to prepare the guest; the installed app does not need Docker Desktop, WSL, Python or toolchain downloads.

The runtime tries Windows Hypervisor Platform (WHPX) if available and falls back to QEMU software emulation (TCG). TCG is slower, especially for a cold ESP32 build. A restricted QEMU virtual network forwards the HTTP/WebSocket service only on an ephemeral host loopback port. The guest has no default route. User projects and caches persist in the application's local data directory, separate from the install directory.

The Windows workflow verifies AMD64 ESP32-S3 Blink without container networking, launches the bundled VM on a Windows runner and checks an offline AVR compile, then builds and silently installs the disk-spanned installer. It uploads a private draft only; first launch on a physical Windows machine and a full ESP32-S3 simulation through the installed IDE are still needed.

Download Setup.exe, all Setup-*.bin slices and the SHA256 manifest together. Check each file against the manifest, then run Setup.exe. The large payload requires multiple files, but installation itself is handled by the setup program. The development installer is unsigned; a production release needs appropriate code signing. Allow additional disk space for guest expansion. At least 8 GB of RAM is recommended. Windows ARM64 is not supported by this build.
