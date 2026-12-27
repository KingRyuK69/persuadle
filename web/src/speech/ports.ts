export interface Listening {
  result: Promise<string>;
  stop(): void;
}

export interface SpeechToText {
  listen(onPartial: (text: string) => void): Listening;
}

export interface SpokenLine {
  text: string;
  /** Proof from the server that the game wrote this line, needed for the cloud voice. */
  signature?: string | null | undefined;
}

export interface TextToSpeech {
  /** Starts loading at once and returns the function that plays the line. */
  prepare(line: SpokenLine): () => Promise<void>;
  cancel(): void;
}

export interface SpeechEngine {
  readonly name: string;
  readonly hearing: SpeechToText | undefined;
  readonly voice: TextToSpeech | undefined;
  /** Keeps the engine busy once, so frame rate can be measured under load. */
  exercise(): Promise<void>;
}

export class SpeechError extends Error {
  override readonly name = "SpeechError";
}

/** This way of listening will never work here, so another should take over. */
export class SpeechUnusableError extends SpeechError {}

export const SAMPLE_LINE = "This is a test of the voice. It should sound clear and steady.";
