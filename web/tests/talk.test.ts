import { afterEach, expect, test, vi } from "vitest";
import type { SpeechEngine, SpokenLine } from "../src/speech/ports";
import { Conversation } from "../src/talk/Conversation";
import { readLines, type TalkEvent } from "../src/talk/client";

const CHARACTER = { id: "oren", openingLine: "Stay back.", startingTrust: 20 };

function silentEngine(spoken: string[]): SpeechEngine {
  const voice = {
    prepare: (line: SpokenLine) => async () => void spoken.push(line.text),
    cancel: () => {},
  };
  return { name: "fake", hearing: undefined, voice, exercise: async () => {} };
}

function answerWith(events: TalkEvent[]) {
  const body = events.map((event) => JSON.stringify(event)).join("\n");
  const fetching = vi.fn(async (_url: string, _init: RequestInit) => new Response(body));
  vi.stubGlobal("fetch", fetching);
  return fetching;
}

afterEach(() => vi.unstubAllGlobals());

test("lines survive being split anywhere, even inside a character", async () => {
  const bytes = new TextEncoder().encode('{"a":"é"}\n{"b":1}');
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of bytes) controller.enqueue(new Uint8Array([byte]));
      controller.close();
    },
  });
  expect(await Array.fromAsync(readLines(body))).toEqual(['{"a":"é"}', '{"b":1}']);
});

test("a reply updates trust, is spoken in order and is remembered", async () => {
  const spoken: string[] = [];
  const conversation = new Conversation(CHARACTER, silentEngine(spoken));
  const fetching = answerWith([
    { type: "reaction", mood: "curious", trust: 34, freed: false },
    { type: "speech", text: "That lantern?", signature: null },
    { type: "speech", text: "It has been dark.", signature: null },
    { type: "finished", source: "fake" },
  ]);
  await conversation.tell("  Who was it for?  ");
  await vi.waitFor(() => expect(conversation.state.status).toBe("ready"));
  expect(conversation.state).toMatchObject({
    trust: 34,
    mood: "curious",
    caption: "That lantern? It has been dark.",
  });
  expect(spoken).toEqual(["That lantern?", "It has been dark."]);

  await conversation.tell("Tell me more");
  const sent = JSON.parse(String(fetching.mock.calls[1]?.[1].body));
  expect(sent).toEqual({
    said: "Tell me more",
    trust: 34,
    history: [{ player: "Who was it for?", character: "That lantern? It has been dark." }],
  });
});

test("a lost connection keeps trust and says what to do", async () => {
  vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("offline")));
  const conversation = new Conversation(CHARACTER, silentEngine([]));
  await conversation.tell("Hello");
  expect(conversation.state).toMatchObject({ status: "ready", trust: 20 });
  expect(conversation.state.notice).toContain("Check your connection");
});

test("leaving mid-reply stops the old reply from changing anything", async () => {
  const conversation = new Conversation(CHARACTER, silentEngine([]));
  answerWith([{ type: "reaction", mood: "warm", trust: 40, freed: false }]);
  const telling = conversation.tell("Hello");
  conversation.leave();
  await telling;
  expect(conversation.state).toMatchObject({ status: "ready", trust: 20 });
});

test("a freed character starts fresh next time", async () => {
  const conversation = new Conversation(CHARACTER, silentEngine([]));
  answerWith([
    { type: "reaction", mood: "warm", trust: 100, freed: true },
    { type: "speech", text: "Mira.", signature: null },
  ]);
  await conversation.tell("Mira?");
  await vi.waitFor(() => expect(conversation.state.status).toBe("freed"));
  conversation.begin();
  expect(conversation.state).toMatchObject({ trust: 20, caption: CHARACTER.openingLine });
});

test("talking over the final line cannot trap the player", async () => {
  const voice = { prepare: () => () => new Promise<void>(() => {}), cancel: () => {} };
  const engine = { ...silentEngine([]), voice };
  const conversation = new Conversation(CHARACTER, engine);
  const fetching = answerWith([
    { type: "reaction", mood: "warm", trust: 100, freed: true },
    { type: "speech", text: "Mira.", signature: null },
  ]);
  await conversation.tell("Mira?");
  await conversation.tell("Hello?");
  expect(fetching).toHaveBeenCalledTimes(1);
  expect(conversation.state).toMatchObject({ status: "speaking", caption: "Mira.", notice: "" });

  conversation.leave();
  expect(conversation.state.status).toBe("freed");
  conversation.begin();
  expect(conversation.state.trust).toBe(CHARACTER.startingTrust);
});
