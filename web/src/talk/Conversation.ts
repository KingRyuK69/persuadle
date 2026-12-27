import { type Listening, type SpeechEngine, SpeechError, type SpokenLine } from "../speech/ports";
import { type Exchange, type Mood, talk } from "./client";

export type Status = "ready" | "listening" | "thinking" | "speaking" | "freed";

export interface TalkState {
  status: Status;
  mood: Mood;
  trust: number;
  /** How far the last thing said moved trust. */
  change: number;
  turns: number;
  caption: string;
  heard: string;
  notice: string;
  replySeconds: number | undefined;
}

interface Character {
  id: string;
  openingLine: string;
  startingTrust: number;
}

export const FULL_TRUST = 100;
const REMEMBERED_EXCHANGES = 20;
const MAX_SPOKEN_LENGTH = 400;

export class Conversation {
  state: TalkState;

  private readonly listeners = new Set<() => void>();
  private history: Exchange[] = [];
  private listening: Listening | undefined;
  private request = new AbortController();
  private speech: Promise<void> = Promise.resolve();
  private turn = 0;

  constructor(
    private readonly character: Character,
    public engine: SpeechEngine,
  ) {
    this.state = this.fresh();
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly snapshot = (): TalkState => this.state;

  begin(): void {
    this.interrupt();
    if (this.isWon) {
      this.history = [];
      this.state = this.fresh();
    }
    if (this.history.length > 0) {
      this.set({ status: "ready", notice: "" });
      return;
    }
    this.set({ status: "speaking", caption: this.character.openingLine, notice: "" });
    this.say({ text: this.character.openingLine });
    this.whenQuiet("ready");
  }

  leave(): void {
    this.interrupt();
    this.set({ status: this.isWon ? "freed" : "ready", heard: "" });
  }

  async listen(): Promise<void> {
    const { hearing } = this.engine;
    if (!hearing || this.state.status === "thinking" || this.isWon) return;
    this.interrupt();
    const { turn } = this;
    this.set({ status: "listening", heard: "", notice: "" });
    try {
      this.listening = hearing.listen((heard) => {
        if (turn === this.turn) this.set({ heard });
      });
      const said = await this.listening.result;
      if (turn !== this.turn) return;
      if (said) return await this.tell(said);
      this.set({ status: "ready", notice: "I didn't catch that. Try once more." });
    } catch (error) {
      if (turn !== this.turn) return;
      const notice =
        error instanceof SpeechError
          ? error.message
          : "The microphone stopped working. You can type instead.";
      this.set({ status: "ready", notice });
    }
  }

  stopListening(): void {
    this.listening?.stop();
    this.set({ status: "thinking" });
  }

  async tell(text: string): Promise<void> {
    const said = text.trim().slice(0, MAX_SPOKEN_LENGTH);
    if (!said || this.isWon) return;
    this.interrupt();
    const { turn } = this;
    const { signal } = this.request;
    const started = performance.now();
    this.set({ status: "thinking", heard: said, notice: "" });

    let reply = "";
    let freed = false;
    try {
      const request = {
        said,
        trust: this.state.trust,
        history: this.history.slice(-REMEMBERED_EXCHANGES),
      };
      for await (const event of talk(this.character.id, request, signal)) {
        if (turn !== this.turn) return;
        if (event.type === "reaction") {
          freed = event.freed;
          this.set({
            mood: event.mood,
            trust: event.trust,
            change: event.trust - this.state.trust,
            turns: this.state.turns + 1,
          });
        } else if (event.type === "speech") {
          if (!reply)
            this.set({ status: "speaking", replySeconds: (performance.now() - started) / 1000 });
          reply = `${reply} ${event.text}`.trim();
          this.set({ caption: reply });
          this.say(event);
        }
      }

      this.history.push({ player: said, character: reply });
      this.whenQuiet(freed ? "freed" : "ready");
    } catch {
      if (turn === this.turn)
        this.set({
          status: "ready",
          notice: "The words didn't carry. Check your connection and say it again.",
        });
    }
  }

  private get isWon(): boolean {
    return this.state.trust >= FULL_TRUST;
  }

  private fresh(): TalkState {
    const { startingTrust: trust } = this.character;
    return {
      status: "ready",
      mood: "wary",
      trust,
      change: 0,
      turns: 0,
      caption: "",
      heard: "",
      notice: "",
      replySeconds: undefined,
    };
  }

  private interrupt(): void {
    this.turn++;
    this.request.abort();
    this.request = new AbortController();
    this.listening?.stop();
    this.listening = undefined;
    this.engine.voice?.cancel();
    this.speech = Promise.resolve();
  }

  private say(line: SpokenLine): void {
    const { turn } = this;
    const play = this.engine.voice?.prepare(line);
    this.speech = this.speech
      .then(() => (turn === this.turn ? play?.() : undefined))
      .catch(() => {
        if (turn === this.turn)
          this.set({ notice: "The voice stopped working, so read along instead." });
      });
  }

  private whenQuiet(status: Status): void {
    const { turn } = this;
    this.speech.then(() => {
      if (turn === this.turn) this.set({ status });
    });
  }

  private set(change: Partial<TalkState>): void {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }
}
