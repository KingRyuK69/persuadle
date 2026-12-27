import { type DeviceRequest, type DeviceResponse, HEARING_SAMPLE_RATE } from "./deviceMessages";
import {
  SAMPLE_LINE,
  type SpeechEngine,
  SpeechError,
  type SpokenLine,
  type TextToSpeech,
} from "./ports";
import { RecordedHearing } from "./recorded";

type RequestBody = DeviceRequest extends infer R
  ? R extends DeviceRequest
    ? Omit<R, "id">
    : never
  : never;
type Answer = Exclude<DeviceResponse, { type: "progress" | "failed" }>;
type Audio = Extract<Answer, { type: "audio" }>;

class DeviceModels {
  private readonly worker = new Worker(new URL("./device.worker.ts", import.meta.url), {
    type: "module",
  });
  private readonly waiting = new Map<
    number,
    { resolve(answer: Answer): void; reject(error: Error): void }
  >();
  private nextId = 0;

  constructor(onProgress: (bytes: number) => void) {
    this.worker.onmessage = ({ data }: MessageEvent<DeviceResponse>) => {
      if (data.type === "progress") return onProgress(data.loadedBytes);
      const pending = this.waiting.get(data.id);
      this.waiting.delete(data.id);
      if (data.type === "failed") pending?.reject(new SpeechError(data.message));
      else pending?.resolve(data);
    };
    this.worker.onerror = () => {
      for (const { reject } of this.waiting.values())
        reject(new SpeechError("On-device speech stopped working"));
      this.waiting.clear();
    };
  }

  ask<T extends Answer["type"]>(
    request: RequestBody,
    expected: T,
  ): Promise<Extract<Answer, { type: T }>> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, {
        resolve: (answer) =>
          answer.type === expected
            ? resolve(answer as Extract<Answer, { type: T }>)
            : reject(new SpeechError(`Expected ${expected} but got ${answer.type}`)),
        reject,
      });
      this.worker.postMessage({ ...request, id });
    });
  }

  dispose(): void {
    this.worker.terminate();
  }
}

async function toHearingSamples(recording: Blob): Promise<Float32Array> {
  const context = new OfflineAudioContext(1, 1, HEARING_SAMPLE_RATE);
  const audio = await context.decodeAudioData(await recording.arrayBuffer());
  return audio.getChannelData(0).slice();
}

class DeviceVoice implements TextToSpeech {
  private readonly context = new AudioContext();
  private playing: AudioBufferSourceNode | undefined;
  private generation = 0;

  constructor(private readonly models: DeviceModels) {}

  prepare({ text }: SpokenLine): () => Promise<void> {
    const generation = this.generation;
    const spoken = this.models.ask({ type: "speak", text }, "audio");
    spoken.catch(() => {});
    return () => this.play(spoken, generation);
  }

  private async play(spoken: Promise<Audio>, generation: number): Promise<void> {
    const { samples, sampleRate } = await spoken;
    if (generation !== this.generation) return;
    await this.context.resume();
    const buffer = this.context.createBuffer(1, samples.length, sampleRate);
    buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.context.destination);
    this.playing = source;
    await new Promise((resolve) => {
      source.onended = resolve;
      source.start();
    });
  }

  cancel(): void {
    this.generation++;
    this.playing?.stop();
    this.playing = undefined;
  }
}

function resample(samples: Float32Array, from: number, to: number): Float32Array {
  const step = from / to;
  return Float32Array.from(
    { length: Math.floor(samples.length / step) },
    (_, i) => samples[Math.floor(i * step)] ?? 0,
  );
}

export async function loadDeviceSpeech(onProgress: (bytes: number) => void): Promise<SpeechEngine> {
  const models = new DeviceModels(onProgress);
  try {
    await models.ask({ type: "load" }, "loaded");
  } catch (error) {
    models.dispose();
    throw error;
  }
  return {
    name: "device",
    hearing: new RecordedHearing(async (recording) => {
      const audio = await toHearingSamples(recording);
      return (await models.ask({ type: "transcribe", audio }, "transcript")).text;
    }),
    voice: new DeviceVoice(models),
    async exercise() {
      const { samples, sampleRate } = await models.ask(
        { type: "speak", text: SAMPLE_LINE },
        "audio",
      );
      const audio = resample(samples, sampleRate, HEARING_SAMPLE_RATE);
      await models.ask({ type: "transcribe", audio }, "transcript");
    },
  };
}
