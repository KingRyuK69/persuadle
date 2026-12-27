import recordings from "@story/recordings.json";
import { lineKey } from "./lineKey";
import type { SpokenLine, TextToSpeech } from "./ports";

const RECORDED = new Set<string>(recordings);
const SILENCE =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

async function fetchCloudVoice({ text, signature }: SpokenLine): Promise<string | undefined> {
  if (!signature) return undefined;
  const response = await fetch("/api/voice", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text, signature }),
  }).catch(() => undefined);
  return response?.ok ? URL.createObjectURL(await response.blob()) : undefined;
}

/**
 * Phones only let a page play sound through a player that was once started by a touch.
 * So the whole game speaks through this one, and `allowSound` starts it on the first touch.
 */
let player: HTMLAudioElement | undefined;
const thePlayer = () => {
  player ??= new Audio();
  return player;
};

export function allowSound(): void {
  const audio = thePlayer();
  if (!audio.paused) return;
  audio.src = SILENCE;
  audio.play().catch(() => {});
}

/** Uses the best voice for each line: a recording, then the cloud, then whatever this device has. */
export class Narrator implements TextToSpeech {
  private finish: (() => void) | undefined;
  private turn = 0;

  constructor(private readonly fallback: TextToSpeech | undefined) {}

  prepare(line: SpokenLine): () => Promise<void> {
    const { turn } = this;
    const key = lineKey(line.text);
    if (RECORDED.has(key)) {
      const url = `/voices/${key}.m4a`;
      void fetch(url).catch(() => {});
      return () => this.speak(url, line, turn);
    }
    if (!line.signature) return this.fallback?.prepare(line) ?? (async () => {});
    const cloud = fetchCloudVoice(line);
    return async () => {
      const url = await cloud;
      try {
        await this.speak(url, line, turn);
      } finally {
        if (url) URL.revokeObjectURL(url);
      }
    };
  }

  cancel(): void {
    this.turn++;
    if (this.finish) player?.pause();
    this.finish?.();
    this.finish = undefined;
    this.fallback?.cancel();
  }

  private async speak(url: string | undefined, line: SpokenLine, turn: number): Promise<void> {
    if (turn !== this.turn) return;
    const hasSpoken = url !== undefined && (await this.play(url));
    if (!hasSpoken && turn === this.turn) await this.fallback?.prepare(line)();
  }

  /** Returns false when this file could not be played. */
  private play(url: string): Promise<boolean> {
    const audio = thePlayer();
    return new Promise((resolve) => {
      this.finish = () => resolve(true);
      audio.onended = () => resolve(true);
      audio.onerror = () => resolve(false);
      audio.src = url;
      audio.play().catch(() => resolve(false));
    });
  }
}
