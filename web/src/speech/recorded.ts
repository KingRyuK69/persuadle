import { type Listening, SpeechError, type SpeechToText } from "./ports";

const LONGEST_RECORDING_MILLISECONDS = 20000;

/** Records the player, then hands the recording to whatever can turn it into words. */
export class RecordedHearing implements SpeechToText {
  constructor(private readonly transcribe: (recording: Blob) => Promise<string>) {}

  listen(): Listening {
    let stop = () => {};
    const stopped = new Promise<void>((resolve) => {
      stop = resolve;
      setTimeout(resolve, LONGEST_RECORDING_MILLISECONDS);
    });
    return { result: this.record(stopped), stop };
  }

  private async record(stopped: Promise<void>): Promise<string> {
    const stream = await navigator.mediaDevices
      ?.getUserMedia({ audio: { channelCount: 1 } })
      .catch(() => undefined);
    if (!stream)
      throw new SpeechError(
        "The microphone is blocked. Allow it in your browser, or type instead.",
      );
    try {
      const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
      const parts: Blob[] = [];
      recorder.ondataavailable = ({ data }) => parts.push(data);
      const finished = new Promise((resolve) => {
        recorder.onstop = resolve;
      });
      recorder.start();
      await stopped;
      recorder.stop();
      await finished;
      return await this.transcribe(new Blob(parts, { type: recorder.mimeType }));
    } finally {
      for (const track of stream.getTracks()) track.stop();
    }
  }
}
