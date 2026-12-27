"""Switches on accounts, and live AI if you want it, for the Vercel project. Asks for your keys."""

import json
import os
import secrets
import subprocess
import sys
from getpass import getpass
from pathlib import Path

ROOT = Path(__file__).parents[1]
VOICES = {
    "deepgram": ("aura-2-draco-en", ""),
    "elevenlabs": ("JBFqnCBsd6RMkjVDRZzb", "eleven_flash_v2"),
}


def set_variable(name: str, value: str) -> None:
    command = ["vercel", "env", "add", name, "production", "--force"]
    result = subprocess.run(command, input=value, text=True, cwd=ROOT, capture_output=True)
    if result.returncode != 0:
        sys.exit(f"Vercel refused {name}: {result.stderr.strip()[-300:]}")
    print(f"  saved {name}")


def create_tables(database_url: str) -> None:
    command = ["uv", "run", "alembic", "upgrade", "head"]
    environment = {**os.environ, "PERSUADLE_DATABASE_URL": database_url}
    environment.pop("VIRTUAL_ENV", None)
    result = subprocess.run(
        command,
        cwd=ROOT / "server",
        env=environment,
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        lines = [line for line in result.stderr.splitlines() if "://" not in line]
        sys.exit("Could not set up the database:\n" + "\n".join(lines[-3:]))
    print("  database is ready")


def ask_ways() -> str:
    print("\nOnly say yes to a sign-in you have already switched on in Supabase (see ACCOUNTS.md).")
    ways = ("google", "microsoft", "email")
    return ",".join(way for way in ways if input(f"  {way}? [y/N] ").strip().lower() == "y")


def switch_on_accounts() -> None:
    url = input("Supabase project URL (https://....supabase.co): ").strip().rstrip("/")
    key = input("Supabase publishable key (sb_publishable_...): ").strip()
    if not url.startswith("https://") or not key.startswith("sb_publishable_"):
        sys.exit("That is not a project URL and a publishable key. Never use the secret key here.")
    ways = ask_ways()
    set_variable("PERSUADLE_SUPABASE_URL", url)
    set_variable("VITE_SUPABASE_URL", url)
    set_variable("VITE_SUPABASE_KEY", key)
    if ways:
        set_variable("VITE_SIGN_IN_WAYS", ways)


def switch_on_speech() -> None:
    keys = {name: getpass(f"{name} API key (optional): ").strip() for name in VOICES}
    voices = [
        {"provider": name, "api_key": key, "voice": VOICES[name][0], "model": VOICES[name][1]}
        for name, key in keys.items()
        if key
    ]
    if voices:
        set_variable("PERSUADLE_VOICES", json.dumps(voices))
    if keys["deepgram"]:
        set_variable("PERSUADLE_HEARING", json.dumps({"api_key": keys["deepgram"]}))


def switch_on_ai(llm_key: str) -> None:
    openrouter = {
        "base_url": "https://openrouter.ai/api/v1",
        "api_key": llm_key,
        "extra_body": {"reasoning": {"enabled": False}},
    }
    llms = [
        {"name": "glm-flash", "model": "z-ai/glm-5.3-flash", **openrouter},
        {"name": "gemma-free", "model": "google/gemma-4-31b-it:free", **openrouter},
    ]
    set_variable("PERSUADLE_LLMS", json.dumps(llms))


def main() -> None:
    print("Secrets are hidden while you paste them, and are sent only to Vercel.\n")
    database_url = getpass("Supabase connection string (transaction pooler, port 6543): ").strip()
    if not database_url:
        sys.exit("The database comes first: it keeps the saves and counts spending.")
    create_tables(database_url)
    set_variable("PERSUADLE_DATABASE_URL", database_url)
    set_variable("PERSUADLE_SIGNING_KEY", secrets.token_hex(32))
    switch_on_accounts()
    llm_key = getpass("\nOpenRouter API key (press Enter to leave live AI off): ").strip()
    if llm_key:
        switch_on_ai(llm_key)
    print("\nVoices and listening. Press Enter to skip any of these.")
    switch_on_speech()
    print("\nDone. Run this to publish it:  vercel deploy --prod")


if __name__ == "__main__":
    main()
