/// <reference lib="webworker" />
import { env, pipeline } from "@huggingface/transformers";
import type { ModelId, Segment, WorkerRequest, WorkerResponse } from "./types";

// O modelo é descarregado do Hugging Face Hub na primeira utilização e
// fica em cache no browser. Nenhum áudio sai do dispositivo.
env.allowLocalModels = false;

interface TranscriberOutput {
  text: string;
  chunks?: WhisperChunk[];
}
type Transcriber = (
  audio: Float32Array,
  options: Record<string, unknown>,
) => Promise<TranscriberOutput | TranscriberOutput[]>;

const cache = new Map<ModelId, Promise<Transcriber>>();

function post(message: WorkerResponse) {
  (self as unknown as Worker).postMessage(message);
}

function getTranscriber(model: ModelId): Promise<Transcriber> {
  let existing = cache.get(model);
  if (!existing) {
    existing = pipeline("automatic-speech-recognition", model, {
      dtype: "q8",
      device: "wasm",
      progress_callback: (info: {
        status: string;
        file?: string;
        progress?: number;
        loaded?: number;
        total?: number;
      }) => {
        post({
          type: "progress",
          status: info.status,
          file: info.file,
          progress: info.progress,
          loaded: info.loaded,
          total: info.total,
        });
      },
    }) as unknown as Promise<Transcriber>;
    // Se o download falhar, não guardar a promise rejeitada.
    existing.catch(() => cache.delete(model));
    cache.set(model, existing);
  }
  return existing;
}

interface WhisperChunk {
  timestamp: [number, number | null];
  text: string;
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { type, audio, model, language } = event.data;
  if (type !== "transcribe") return;

  try {
    post({ type: "status", message: "A carregar o modelo Whisper…" });
    const transcriber = await getTranscriber(model);

    post({
      type: "status",
      message: "A transcrever… isto pode demorar, sobretudo em ficheiros longos.",
    });

    const output = await transcriber(audio, {
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: true,
      ...(language !== "auto"
        ? { language, task: "transcribe" as const }
        : { task: "transcribe" as const }),
    });

    const result = Array.isArray(output) ? output[0] : output;
    const chunks: WhisperChunk[] =
      (result as { chunks?: WhisperChunk[] }).chunks ?? [];

    const duration = audio.length / 16000;
    const segments: Segment[] = chunks
      .map((chunk, i) => {
        const start = chunk.timestamp?.[0] ?? 0;
        const nextStart = chunks[i + 1]?.timestamp?.[0];
        const end = chunk.timestamp?.[1] ?? nextStart ?? duration;
        return { start, end: Math.max(end, start), text: chunk.text.trim() };
      })
      .filter((seg) => seg.text.length > 0);

    const text = (result.text ?? segments.map((s) => s.text).join(" ")).trim();
    post({ type: "result", text, segments });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    post({
      type: "error",
      message:
        "A transcrição falhou. Causas comuns: falta de memória (ficheiro " +
        `demasiado longo ou modelo demasiado grande) ou falha no download do modelo. Detalhe: ${detail}`,
    });
  }
};
