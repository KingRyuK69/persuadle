import { type Listening, SpeechError, type SpeechToText, SpeechUnusableError } from "./ports";
import { RecordedHearing } from "./recorded";

/** Asks the game's own server for the words, for browsers that can't listen themselves. */
async function askServer(recording: Blob): Promise<string> {
  const response = await fetch("/api/hear", {
    method: "POST",
    headers: { "content-type": recording.type || "audio/webm" },
    body: recording,
  }).catch(() => undefined);
  if (response?.status === 429)
    throw new SpeechError("That's all the listening for today. You can type instead.");
  if (!response?.ok) throw new SpeechError("I couldn't hear that. Try again, or type instead.");
  return ((await response.json()) as { text: string }).text;
}

async function canServerListen(): Promise<boolean> {
  const response = await fetch("/api/health");
  return ((await response.json()) as { hearing?: boolean }).hearing === true;
}

/** Listens with the browser until that proves broken, then with the server. */
export class SteadyHearing implements SpeechToText {
  private isBrowserBroken: boolean;

  constructor(
    private readonly browser: SpeechToText | undefined,
    private readonly server: SpeechToText = new RecordedHearing(askServer),
    private readonly isServerReady: () => Promise<boolean> = canServerListen,
  ) {
    this.isBrowserBroken = browser === undefined;
  }

  listen(onPartial: (text: string) => void): Listening {
    if (this.browser && !this.isBrowserBroken) {
      const { result, stop } = this.browser.listen(onPartial);
      return { result: result.catch((error: unknown) => this.giveUpOnBrowser(error)), stop };
    }
    return this.listenWithServer(onPartial);
  }

  private listenWithServer(onPartial: (text: string) => void): Listening {
    let stop = () => {};
    let isStopped = false;
    const begin = async () => {
      if (!(await this.isServerReady().catch(() => false)))
        throw new SpeechError(
          "This browser can't listen. Use Chrome, Edge or Safari, or type instead.",
        );
      if (isStopped) return "";
      const listening = this.server.listen(onPartial);
      stop = listening.stop;
      onPartial("Listening… press the button again when you finish.");
      return listening.result;
    };
    return {
      result: begin(),
      stop: () => {
        isStopped = true;
        stop();
      },
    };
  }

  private async giveUpOnBrowser(error: unknown): Promise<string> {
    if (!(error instanceof SpeechUnusableError)) throw error;
    this.isBrowserBroken = true;
    if (await this.isServerReady().catch(() => false))
      throw new SpeechError("Your browser couldn't listen, so I will. Press the microphone again.");
    throw error;
  }
}
