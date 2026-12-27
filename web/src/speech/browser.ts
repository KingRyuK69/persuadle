import { SteadyHearing } from "./hearing";
import {
  type Listening,
  SAMPLE_LINE,
  type SpeechEngine,
  SpeechError,
  type SpeechToText,
  SpeechUnusableError,
  type SpokenLine,
  type TextToSpeech,
} from "./ports";

interface RecognitionResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type RecognitionConstructor = new () => Recognition;

const ERROR_MESSAGES: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow it in your browser, or type instead.",
  "audio-capture": "No microphone was found. You can type instead.",
};
const UNUSABLE = new Set(["network", "service-not-allowed", "language-not-supported"]);
const UNUSABLE_MESSAGE =
  "Your browser's speech service isn't answering. Use Chrome, Edge or Safari, or type instead.";
/** Working services answer, or say they heard nothing, well before this. */
const ANSWERS_WITHIN_MILLISECONDS = 12000;
const ENDS_WITHIN_MILLISECONDS = 3000;
const LONGEST_SPEECH_SECONDS = 20;

function findRecognition(): RecognitionConstructor | undefined {
  const scope = window as unknown as Record<string, RecognitionConstructor | undefined>;
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
}

class BrowserHearing implements SpeechToText {
  constructor(private readonly create: RecognitionConstructor) {}

  listen(onPartial: (text: string) => void): Listening {
    const recognition = new this.create();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    let heard = "";
    let settleSoon = () => {};
    const result = new Promise<string>((resolve, reject) => {
      const watch = setTimeout(() => {
        reject(new SpeechUnusableError(UNUSABLE_MESSAGE));
        recognition.abort();
      }, ANSWERS_WITHIN_MILLISECONDS);
      settleSoon = () => {
        clearTimeout(watch);
        setTimeout(() => resolve(heard.trim()), ENDS_WITHIN_MILLISECONDS);
      };
      recognition.onresult = (event) => {
        clearTimeout(watch);
        heard = Array.from(event.results, (alternatives) => alternatives[0]?.transcript ?? "").join(
          " ",
        );
        onPartial(heard);
      };
      recognition.onerror = ({ error }) => {
        clearTimeout(watch);
        const message = ERROR_MESSAGES[error];
        if (UNUSABLE.has(error)) reject(new SpeechUnusableError(UNUSABLE_MESSAGE));
        else if (message) reject(new SpeechError(message));
      };
      recognition.onend = () => {
        clearTimeout(watch);
        resolve(heard.trim());
      };
    });
    recognition.start();
    const stop = () => {
      recognition.stop();
      settleSoon();
    };
    return { result, stop };
  }
}

const PREFERRED_VOICES = ["(Premium)", "(Enhanced)", "Natural", "Google UK English Male", "Daniel"];

function pickVoice(): SpeechSynthesisVoice | undefined {
  const english = speechSynthesis.getVoices().filter((voice) => voice.lang.startsWith("en"));
  const preferred = PREFERRED_VOICES.map((name) =>
    english.find((voice) => voice.name.includes(name)),
  );
  return preferred.find(Boolean) ?? english[0];
}

class BrowserVoice implements TextToSpeech {
  prepare({ text }: SpokenLine): () => Promise<void> {
    return () => this.speak(text);
  }

  private speak(text: string): Promise<void> {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = pickVoice() ?? null;
    utterance.lang = utterance.voice?.lang ?? "en-GB";
    utterance.rate = 0.98;
    utterance.pitch = 0.95;
    return new Promise((resolve) => {
      const giveUp = setTimeout(resolve, LONGEST_SPEECH_SECONDS * 1000);
      const finish = () => {
        clearTimeout(giveUp);
        resolve();
      };
      utterance.onend = finish;
      utterance.onerror = finish;
      speechSynthesis.speak(utterance);
    });
  }

  cancel(): void {
    speechSynthesis.cancel();
  }
}

export function createBrowserSpeech(): SpeechEngine {
  const recognition = findRecognition();
  const voice = "speechSynthesis" in window ? new BrowserVoice() : undefined;
  return {
    name: "browser",
    hearing: new SteadyHearing(recognition && new BrowserHearing(recognition)),
    voice,
    exercise: async () => voice?.prepare({ text: SAMPLE_LINE })(),
  };
}
