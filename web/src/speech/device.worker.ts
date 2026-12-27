import {
  type AutomaticSpeechRecognitionPipeline,
  type ProgressInfo,
  pipeline,
} from "@huggingface/transformers";
import { KokoroTTS } from "kokoro-js";
import type { DeviceRequest, DeviceResponse } from "./deviceMessages";

const HEARING_MODEL = "onnx-community/moonshine-base-ONNX";
const VOICE_MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
const VOICE = "bm_george";

let models: { hearing: AutomaticSpeechRecognitionPipeline; voice: KokoroTTS } | undefined;

function reply(message: DeviceResponse, transfer: Transferable[] = []): void {
  self.postMessage(message, { transfer });
}

interface GpuNavigator {
  gpu?: { requestAdapter(): Promise<unknown> };
}

async function chooseVoiceDevice() {
  const adapter = await (navigator as GpuNavigator).gpu?.requestAdapter().catch(() => null);
  const isPhone = /android|iphone|ipad/i.test(navigator.userAgent);
  return adapter && !isPhone
    ? ({ dtype: "fp32", device: "webgpu" } as const)
    : ({ dtype: "q8", device: "wasm" } as const);
}

async function load(id: number): Promise<void> {
  const loaded = new Map<string, number>();
  const progress_callback = (info: ProgressInfo) => {
    if (info.status !== "progress") return;
    loaded.set(`${info.name}/${info.file}`, info.loaded);
    reply({
      id,
      type: "progress",
      loadedBytes: [...loaded.values()].reduce((sum, bytes) => sum + bytes, 0),
    });
  };
  const [hearing, voice] = await Promise.all([
    pipeline("automatic-speech-recognition", HEARING_MODEL, {
      dtype: "q8",
      device: "wasm",
      progress_callback,
    }),
    KokoroTTS.from_pretrained(VOICE_MODEL, { ...(await chooseVoiceDevice()), progress_callback }),
  ]);
  models = { hearing: hearing as AutomaticSpeechRecognitionPipeline, voice };
  reply({ id, type: "loaded" });
}

async function handle(request: DeviceRequest): Promise<void> {
  if (request.type === "load") return load(request.id);
  if (!models) throw new Error("Speech models are not loaded");
  if (request.type === "transcribe") {
    const output = await models.hearing(request.audio);
    const { text } = Array.isArray(output) ? (output[0] ?? { text: "" }) : output;
    return reply({ id: request.id, type: "transcript", text: text.trim() });
  }
  const { audio, sampling_rate } = await models.voice.generate(request.text, {
    voice: VOICE,
    speed: 0.92,
  });
  reply({ id: request.id, type: "audio", samples: audio, sampleRate: sampling_rate }, [
    audio.buffer as ArrayBuffer,
  ]);
}

self.onmessage = async ({ data }: MessageEvent<DeviceRequest>) => {
  try {
    await handle(data);
  } catch (error) {
    reply({
      id: data.id,
      type: "failed",
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
