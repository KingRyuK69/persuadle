import { execFile } from "node:child_process";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { KokoroTTS } from "kokoro-js";
import { createServer } from "vite";

const run = promisify(execFile);
const VOICES = "public/voices";
const INDEX = "src/story/recordings.json";
const MAELA = { voice: "bf_emma", speed: 1.06 };
const EDRANE = { voice: "bm_lewis", speed: 0.82 };
const VOICE_OF = {
  oren: { voice: "bm_george", speed: 0.94 },
  toma: { voice: "am_fenrir", speed: 1.04 },
};

const vite = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "error",
});
const { STORY, questFor } = await vite.ssrLoadModule("/src/adventure/quests.ts");
const { maela, edrane } = JSON.parse(await readFile("src/story/text.json", "utf8"));
const { lineKey } = await vite.ssrLoadModule("/src/speech/lineKey.ts");

const quests = Array.from({ length: STORY.length + 5 }, (_, i) => questFor(i).brief);
const lines = new Map();
for (const text of [...quests, ...Object.values(maela)])
  lines.set(lineKey(text), { text, ...MAELA });
for (const text of Object.values(edrane)) lines.set(lineKey(text), { text, ...EDRANE });
for (const [id, voice] of Object.entries(VOICE_OF)) {
  const scene = JSON.parse(await readFile(`../server/src/persuadle/story/${id}.json`, "utf8"));
  lines.set(lineKey(scene.opening_line), { text: scene.opening_line, ...voice });
  for (const text of [scene.freed_line, ...scene.fallback_turns.map((turn) => turn.line)])
    lines.set(lineKey(text), { text, ...voice });
}
await vite.close();

await mkdir(VOICES, { recursive: true });
const existing = new Set((await readdir(VOICES)).map((file) => file.replace(".m4a", "")));
for (const key of existing) if (!lines.has(key)) await rm(`${VOICES}/${key}.m4a`);

const missing = [...lines].filter(([key]) => !existing.has(key));
if (missing.length > 0) {
  const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", {
    dtype: "fp32",
    device: "cpu",
  });
  for (const [key, { text, voice, speed }] of missing) {
    const wav = `${VOICES}/${key}.wav`;
    await (await tts.generate(text, { voice, speed })).save(wav);
    await run("afconvert", ["-f", "m4af", "-d", "aac", "-b", "48000", wav, `${VOICES}/${key}.m4a`]);
    await rm(wav);
  }
}
await writeFile(INDEX, `${JSON.stringify([...lines.keys()].sort(), null, 2)}\n`);
console.log(`${lines.size} lines, ${missing.length} newly recorded`);
