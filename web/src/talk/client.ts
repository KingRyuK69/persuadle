export type Mood = "wary" | "angry" | "sad" | "curious" | "warm";

export type TalkEvent =
  | { type: "reaction"; mood: Mood; trust: number; freed: boolean }
  | { type: "speech"; text: string; signature: string | null }
  | { type: "finished"; source: string };

export interface Exchange {
  player: string;
  character: string;
}

export interface TalkRequest {
  said: string;
  trust: number;
  history: readonly Exchange[];
}

export async function* readLines(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let held = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      held += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const lines = held.split("\n");
      held = lines.pop() ?? "";
      yield* lines.filter(Boolean);
      if (done) break;
    }
    if (held) yield held;
  } finally {
    reader.cancel().catch(() => {});
  }
}

export function wakeServer(): void {
  fetch("/api/health").catch(() => {});
}

export async function* talk(
  sceneId: string,
  request: TalkRequest,
  signal: AbortSignal,
): AsyncGenerator<TalkEvent> {
  const response = await fetch(`/api/scenes/${sceneId}/talk`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
    signal,
  });
  if (!response.ok || !response.body)
    throw new Error(`The talk request failed with status ${response.status}`);
  for await (const line of readLines(response.body)) yield JSON.parse(line) as TalkEvent;
}
