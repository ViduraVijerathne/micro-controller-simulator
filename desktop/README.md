# WellassaRobotic IDE offline desktop development

The online source snapshot is in [wellassarobotic-ide-online](https://github.com/ViduraVijerathne/wellassarobotic-ide-online). This repository contains the offline development build.

The Electron window opens the local IDE on 127.0.0.1:3081. Docker Engine runs the existing FastAPI compiler, bundled frontend and QEMU emulator on the same computer. The desktop session uses a fixed local origin so editor storage survives restarts. The desktop process uses the local image and does not pull an image at startup.

## Prepare the runtime on a connected build machine

Install Docker Engine or Docker Desktop and Node.js. Use an amd64 Docker runtime for the first build. Supply the Linux amd64 QEMU and ROM files under prebuilt/qemu/ as described in the [QEMU guide](../docs/BUILD-QEMU.md), or provide an authorized Velxio build key as a BuildKit secret.

Run from the repository root. Omit the secret flag if all QEMU files are local.

~~~sh
docker build --platform linux/amd64 --target offline \
  --secret id=qemu_license_key,env=VELXIO_LICENSE_KEY \
  --file Dockerfile.standalone \
  --tag wellassarobotic-ide-offline:local .
npm --prefix desktop install
npm --prefix desktop test
~~~

The offline image preinstalls the AVR, RP2040 and ATtiny toolchains and includes the ESP-IDF and QEMU files from the existing runtime. Runtime third-party library downloads and ESP-IDF managed components are outside the initial offline board test. Bring the libraries and components you need as local files, and verify each target sketch with networking disconnected.

## Verify the offline runtime

Run the smoke check from the repository root with Bash.

~~~sh
bash desktop/verify-offline.sh
~~~

The container starts with Docker networking disabled. The test compiles Arduino Uno Blink and ESP32-S3 Blink. It starts the compiled ESP32-S3 firmware through the local simulation WebSocket and waits for serial output.

## Open the desktop IDE

With Docker running and the runtime image present, launch the app. The install step above needs to have run on this computer or as part of producing a packaged desktop app.

~~~sh
npm --prefix desktop start
~~~

To move the runtime to an offline machine with Docker, export and load the image using a local file.

~~~sh
docker save -o wellassarobotic-ide-offline.tar wellassarobotic-ide-offline:local
docker load -i wellassarobotic-ide-offline.tar
~~~

The Docker image and desktop launcher are separate deliverables. Native Windows/macOS installer packaging and platform validation are pending.
