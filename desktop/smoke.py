"""Verify the bundled compiler and ESP32-S3 emulator without external networking."""
import asyncio
import json
import time
import urllib.error
import urllib.request

import websockets


BASE = "http://127.0.0.1"
AVR_BLINK = """
void setup() { pinMode(LED_BUILTIN, OUTPUT); }
void loop() {
  digitalWrite(LED_BUILTIN, HIGH); delay(250);
  digitalWrite(LED_BUILTIN, LOW); delay(250);
}
"""
S3_BLINK = """
void setup() {
  Serial.begin(115200);
  pinMode(4, OUTPUT);
}
void loop() {
  digitalWrite(4, HIGH);
  Serial.println("Wellassa offline S3");
  delay(250);
  digitalWrite(4, LOW);
  delay(250);
}
"""


def request(path, payload=None, timeout=15):
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(
        BASE + path, data=data, headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=timeout) as response:
        return json.load(response)


def wait_for_runtime():
    deadline = time.monotonic() + 90
    while time.monotonic() < deadline:
        try:
            request("/health", timeout=2)
            return
        except (OSError, urllib.error.URLError):
            time.sleep(1)
    raise RuntimeError("Local FastAPI runtime did not become ready")


def compile_sketch(fqbn, code, output):
    job = request("/api/compile/start", {"board_fqbn": fqbn, "code": code})
    deadline = time.monotonic() + 900
    while time.monotonic() < deadline:
        status = request(f"/api/compile/status/{job['job_id']}")
        if status["state"] == "error":
            raise RuntimeError(status.get("error") or status.get("stdout"))
        if status["state"] == "done":
            result = status.get("result") or {}
            if not result.get("success") or not result.get(output):
                raise RuntimeError(f"{fqbn} compile failed: {result}")
            print(f"{fqbn}: firmware compiled", flush=True)
            return result[output]
        time.sleep(2)
    raise RuntimeError(f"{fqbn} compile exceeded 15 minutes")


async def verify_s3(firmware):
    async with websockets.connect("ws://127.0.0.1/api/simulation/ws/offline-smoke") as socket:
        await socket.send(json.dumps({
            "type": "start_esp32",
            "data": {"board": "esp32-s3", "firmware_b64": firmware},
        }))
        output = ""
        async with asyncio.timeout(45):
            async for message in socket:
                event = json.loads(message)
                if event["type"] == "error":
                    raise RuntimeError(event["data"])
                if event["type"] == "serial_output":
                    output = (output + event["data"]["data"])[-4096:]
                    if "Wellassa offline S3" in output:
                        print("ESP32-S3: QEMU booted the sketch and emitted serial output")
                        await socket.send(json.dumps({"type": "stop_esp32"}))
                        return
        raise RuntimeError("Simulation stopped before the expected serial output")


if __name__ == "__main__":
    wait_for_runtime()
    compile_sketch("arduino:avr:uno", AVR_BLINK, "hex_content")
    firmware = compile_sketch("esp32:esp32:esp32s3", S3_BLINK, "binary_content")
    asyncio.run(verify_s3(firmware))
