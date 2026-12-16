"""Omit the pinned ATtiny upload-only program from the ARM simulator image."""
import json
import sys
from pathlib import Path


path = Path(sys.argv[1])
index = json.loads(path.read_text())
package = next(item for item in index["packages"] if item["name"] == "ATTinyCore")
platform = next(item for item in package["platforms"] if item["version"] == "1.4.1")
platform["toolsDependencies"] = [
    tool for tool in platform["toolsDependencies"]
    if (tool["packager"], tool["name"]) != ("ATTinyCore", "micronucleus")
]
path.write_text(json.dumps(index))
