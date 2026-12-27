# Persuadle World

A free browser adventure. Ride out from the last lit town, clear a three-floor dungeon, race the lantern road, and talk a stone man back to life by voice or typing.

Live: https://persuadle.vercel.app

## Run it

With Docker, everything at once on http://localhost:8080:

```bash
docker compose up --build
```

Or for development, on http://localhost:5173:

```bash
cd server && cp .env.example .env && uv sync && uv run uvicorn persuadle.entrypoints.asgi:app --port 8000
cd web && npm install && npm run dev
```

Without an LLM, characters use the lines written in their scene file. Add OpenAI-compatible endpoints to `server/.env` to give them minds. They are tried in order.

## The story is not here

The engine is public. The game's own story, character lines, recorded voices and AI instructions are private. This repository carries a short sample of each instead, in `web/src/story.sample` and `server/src/persuadle/story_sample`, so everything builds, runs and passes its tests. A `story` folder beside either one is used first when it exists.

## How it works

| Part | Where | What it does |
|---|---|---|
| Website | `web/src/site` | Loads first and stays small. The game loads when you press Play |
| World | `web/src/world` | Three.js. Every model and texture is made in code, so there are no assets to license |
| Adventure | `web/src/adventure` | Quests, ranks, loot and saves as plain functions with tests |
| Dungeon | `web/src/world/dungeon` | Enemy rules know nothing about graphics, so tests play whole boss fights in milliseconds |
| Accounts | `web/src/account` | Saves work without an account. With one they follow the player, and clashes are always asked about |
| Speech | `web/src/speech` | Best voice first: a recording, then the cloud, then this device. Listening falls back from the browser to the server |
| Conversation | `server` | FastAPI streams each reply. The LLM suggests how much trust to add, and [`rules.py`](server/src/persuadle/domain/rules.py) limits it |

**Spending** is counted in Postgres before any paid call: a daily limit for each player and one for the whole game. Past the limit, Oren uses his written lines and the game goes on. A hosted server without a database never calls a paid service. The voice endpoint only speaks lines the server signed, so it cannot be used as a free voice service.

## Go live

`vercel.json` puts the web app and the server in one Vercel project.

```bash
python3 scripts/go-live.py     # asks for your keys, then sets everything up; see ACCOUNTS.md
vercel deploy --prod
```

## Checks

```bash
cd server && uv run ruff check && uv run pyright && uv run lint-imports && uv run pytest
cd web && npm run lint && npm test && npm run build
cd web && npm run preview & npm run smoke      # plays the game in Chrome; needs the server running
```

To watch the test play in a real window: `WATCH=1 npm run smoke haggling`.

The database tests run when `PERSUADLE_TEST_DATABASE_URL` points at an empty Postgres. `npm run voices` records new scripted lines (macOS) and `npm run pictures` retakes the website's pictures from the game.

For comparing pictures, the game accepts `?quality=low|medium|high`, `?hour=17`, `?at=x,z` and `?hold`, which stops the clock.

## Rights

The code is here to read and learn from. It is not open source: see [LICENSE](LICENSE).
