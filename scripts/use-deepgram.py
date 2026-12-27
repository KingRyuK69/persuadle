"""Gives the local server a Deepgram voice and hearing. The key is typed hidden and kept only in server/.env."""

import json
import sys
from getpass import getpass
from pathlib import Path

ENV = Path(__file__).parents[1] / "server/.env"
VOICES = "PERSUADLE_VOICES="
HEARING = "PERSUADLE_HEARING="

key = getpass("New Deepgram API key: ").strip()
if not key:
    sys.exit("Nothing was changed.")
lines = ENV.read_text().splitlines() if ENV.exists() else []
voice = {"provider": "deepgram", "api_key": key, "voice": "aura-2-draco-en"}
kept = [line for line in lines if not line.startswith((VOICES, HEARING))]
ENV.touch(mode=0o600)
added = [VOICES + json.dumps([voice]), HEARING + json.dumps({"api_key": key})]
ENV.write_text("\n".join([*kept, *added]) + "\n")
print("Saved. Restart the server to hear it.")
