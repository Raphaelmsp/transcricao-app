export interface Segment {
  start: number;
  end: number;
  text: string;
}

export type Language = "auto" | "portuguese" | "english" | "spanish";

export const MODELS = [
  {
    id: "Xenova/whisper-tiny",
    label: "Whisper Tiny — mais rápido",
    hint: "Download mais pequeno (~40 MB). Qualidade básica, útil para testes e ficheiros longos.",
  },
  {
    id: "Xenova/whisper-base",
    label: "Whisper Base — recomendado",
    hint: "Bom equilíbrio entre velocidade e qualidade em português (~80 MB).",
  },
  {
    id: "Xenova/whisper-small",
    label: "Whisper Small — melhor qualidade",
    hint: "Download maior (~250 MB) e bastante mais lento no browser. Só para ficheiros curtos.",
  },
] as const;

export type ModelId = (typeof MODELS)[number]["id"];

// Mensagens trocadas com o Web Worker
export type WorkerRequest = {
  type: "transcribe";
  audio: Float32Array;
  model: ModelId;
  language: Language;
};

export type WorkerResponse =
  | {
      type: "progress";
      status: string;
      file?: string;
      progress?: number;
      loaded?: number;
      total?: number;
    }
  | { type: "status"; message: string }
  | { type: "result"; text: string; segments: Segment[] }
  | { type: "error"; message: string };
