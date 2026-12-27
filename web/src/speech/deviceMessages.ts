export type DeviceRequest =
  | { id: number; type: "load" }
  | { id: number; type: "transcribe"; audio: Float32Array }
  | { id: number; type: "speak"; text: string };

export type DeviceResponse =
  | { id: number; type: "progress"; loadedBytes: number }
  | { id: number; type: "loaded" }
  | { id: number; type: "transcript"; text: string }
  | { id: number; type: "audio"; samples: Float32Array; sampleRate: number }
  | { id: number; type: "failed"; message: string };

export const HEARING_SAMPLE_RATE = 16000;
