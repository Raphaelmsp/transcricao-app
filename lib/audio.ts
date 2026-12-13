/**
 * Descodifica áudio/vídeo no browser e devolve amostras mono a 16 kHz,
 * o formato que o Whisper espera.
 *
 * Usa a Web Audio API (`decodeAudioData`), por isso os formatos suportados
 * dependem do browser: mp3/wav/m4a/ogg costumam funcionar em todo o lado;
 * mp4/webm funcionam na maioria dos browsers modernos; mov só quando o
 * browser consegue descodificar o contentor/codec.
 */
export async function decodeTo16kMono(
  file: File,
): Promise<{ samples: Float32Array; duration: number }> {
  const arrayBuffer = await file.arrayBuffer();

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) {
    throw new Error("Este browser não suporta a Web Audio API.");
  }

  const ctx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    // decodeAudioData "consome" o buffer; passamos uma cópia.
    decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
  } catch {
    throw new Error(
      "Não foi possível descodificar este ficheiro neste browser. " +
        "Verifica se é áudio/vídeo válido (mp3, wav, m4a, ogg, mp4, webm) " +
        "ou converte-o para mp3/wav e tenta novamente. Ficheiros .mov e " +
        "alguns codecs de vídeo podem não ser suportados.",
    );
  } finally {
    void ctx.close().catch(() => undefined);
  }

  const duration = decoded.duration;
  if (!duration || decoded.length === 0) {
    throw new Error("O ficheiro não parece conter áudio.");
  }

  // Resample + downmix para mono a 16 kHz com OfflineAudioContext.
  const targetRate = 16000;
  const offline = new OfflineAudioContext(
    1,
    Math.max(1, Math.ceil(duration * targetRate)),
    targetRate,
  );
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start(0);
  const rendered = await offline.startRendering();
  // Copia para um Float32Array próprio (transferível para o worker).
  const samples = new Float32Array(rendered.getChannelData(0));
  return { samples, duration };
}

/** Lê a duração a partir dos metadados, sem descodificar tudo. */
export function probeDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const el = document.createElement(file.type.startsWith("video") ? "video" : "audio");
    const done = (value: number | null) => {
      URL.revokeObjectURL(url);
      resolve(value);
    };
    el.preload = "metadata";
    el.onloadedmetadata = () =>
      done(Number.isFinite(el.duration) ? el.duration : null);
    el.onerror = () => done(null);
    setTimeout(() => done(null), 8000);
    el.src = url;
  });
}

export const ACCEPTED_EXTENSIONS = [
  "mp3",
  "wav",
  "m4a",
  "ogg",
  "oga",
  "opus",
  "flac",
  "aac",
  "mp4",
  "webm",
  "mov",
  "mkv",
];

export function isAcceptedFile(file: File): boolean {
  if (file.type.startsWith("audio/") || file.type.startsWith("video/")) return true;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return ACCEPTED_EXTENSIONS.includes(ext);
}
