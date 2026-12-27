import oren from "@scenes/oren.json";
import toma from "@scenes/toma.json";
import recordings from "@story/recordings.json";
import text from "@story/text.json";
import { expect, test } from "vitest";
import { questFor, STORY } from "../src/adventure/quests";
import { SteadyHearing } from "../src/speech/hearing";
import { lineKey } from "../src/speech/lineKey";
import { SpeechError, type SpeechToText, SpeechUnusableError } from "../src/speech/ports";

const saying = (answer: string | Error): SpeechToText & { asked: number } => ({
  asked: 0,
  listen() {
    this.asked++;
    return {
      result: answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer),
      stop() {},
    };
  },
});
const ready = async () => true;
const heard = (hearing: SpeechToText) => hearing.listen(() => {}).result;

test("a browser that can't listen is replaced by the server after one try", async () => {
  const browser = saying(new SpeechUnusableError("no service"));
  const server = saying("hello");
  const hearing = new SteadyHearing(browser, server, ready);
  await expect(heard(hearing)).rejects.toThrow("Press the microphone again");
  await expect(heard(hearing)).resolves.toBe("hello");
  expect(browser.asked).toBe(1);
});

test("a blocked microphone or a working browser never uses the server", async () => {
  const server = saying("hello");
  await expect(
    heard(new SteadyHearing(saying(new SpeechError("blocked")), server, ready)),
  ).rejects.toThrow("blocked");
  await expect(heard(new SteadyHearing(saying("hi"), server, ready))).resolves.toBe("hi");
  expect(server.asked).toBe(0);
});

test("with nobody able to listen, the player is told what to do", async () => {
  const hearing = new SteadyHearing(undefined, saying("hello"), async () => false);
  await expect(heard(hearing)).rejects.toThrow("type instead");
});

test.skipIf(recordings.length === 0)("every line written for a character has a recording", () => {
  const lines = [
    ...Object.values(text.maela),
    ...Object.values(text.edrane),
    ...Array.from({ length: STORY.length + 5 }, (_, i) => questFor(i).brief),
    ...[oren, toma].flatMap(({ opening_line, freed_line, fallback_turns }) => [
      opening_line,
      freed_line,
      ...fallback_turns.map(({ line }) => line),
    ]),
  ];
  expect(lines.filter((line) => !new Set<string>(recordings).has(lineKey(line)))).toEqual([]);
});
