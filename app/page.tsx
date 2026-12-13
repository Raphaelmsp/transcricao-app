"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { decodeTo16kMono, isAcceptedFile, probeDuration } from "@/lib/audio";
import {
  baseName,
  downloadText,
  formatBytes,
  formatDuration,
  formatTimestamp,
  segmentsToSrt,
  segmentsToVtt,
} from "@/lib/format";
import { downloadDocx } from "@/lib/docx";
import { MODELS, type Language, type ModelId, type Segment, type WorkerResponse } from "@/lib/types";

type Phase = "idle" | "decoding" | "downloading" | "transcribing" | "done" | "error";

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [language, setLanguage] = useState<Language>("portuguese");
  const [model, setModel] = useState<ModelId>("Xenova/whisper-base");
  const [phase, setPhase] = useState<Phase>("idle");
  const [status, setStatus] = useState("");
  const [downloadPct, setDownloadPct] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [segments, setSegments] = useState<Segment[]>([]);
  const [dragging, setDragging] = useState(false);
  const [copied, setCopied] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const workerRef = useRef<Worker | null>(null);
  const downloadsRef = useRef(new Map<string, { loaded: number; total: number }>());

  const busy = phase === "decoding" || phase === "downloading" || phase === "transcribing";

  useEffect(() => () => workerRef.current?.terminate(), []);

  const pickFile = useCallback(async (candidate: File | undefined | null) => {
    if (!candidate) return;
    setError(null);
    if (!isAcceptedFile(candidate)) {
      setError(
        "Formato não reconhecido. Usa um ficheiro de áudio ou vídeo (mp3, wav, m4a, ogg, mp4, webm, mov).",
      );
      return;
    }
    setFile(candidate);
    setDuration(null);
    setText("");
    setSegments([]);
    setPhase("idle");
    setStatus("");
    setDuration(await probeDuration(candidate));
  }, []);

  const getWorker = useCallback((): Worker => {
    if (!workerRef.current) {
      workerRef.current = new Worker(
        new URL("../lib/transcribe.worker.ts", import.meta.url),
        { type: "module" },
      );
    }
    return workerRef.current;
  }, []);

  const transcribe = useCallback(async () => {
    if (!file || busy) return;
    setError(null);
    setText("");
    setSegments([]);
    setCopied(false);
    downloadsRef.current.clear();
    setDownloadPct(null);

    try {
      setPhase("decoding");
      setStatus("A extrair e preparar o áudio (16 kHz mono)…");
      const { samples, duration: decodedDuration } = await decodeTo16kMono(file);
      setDuration(decodedDuration);

      const worker = getWorker();
      setPhase("downloading");
      setStatus("A carregar o modelo Whisper…");

      await new Promise<void>((resolve, reject) => {
        const onMessage = (event: MessageEvent<WorkerResponse>) => {
          const msg = event.data;
          if (msg.type === "progress") {
            if (msg.file && msg.total) {
              downloadsRef.current.set(msg.file, {
                loaded: msg.loaded ?? 0,
                total: msg.total,
              });
              let loaded = 0;
              let total = 0;
              downloadsRef.current.forEach((v) => {
                loaded += v.loaded;
                total += v.total;
              });
              if (total > 0) setDownloadPct(Math.min(100, Math.round((loaded / total) * 100)));
            }
            if (msg.status === "ready") {
              setDownloadPct(100);
              setPhase("transcribing");
            }
          } else if (msg.type === "status") {
            setStatus(msg.message);
            if (msg.message.startsWith("A transcrever")) setPhase("transcribing");
          } else if (msg.type === "result") {
            cleanup();
            setText(msg.text);
            setSegments(msg.segments);
            setPhase("done");
            setStatus(
              msg.text
                ? "Transcrição concluída. Podes editar o texto antes de copiar ou descarregar."
                : "Transcrição concluída, mas não foi detetada fala no ficheiro.",
            );
            resolve();
          } else if (msg.type === "error") {
            cleanup();
            reject(new Error(msg.message));
          }
        };
        const onError = (event: ErrorEvent) => {
          cleanup();
          reject(new Error(event.message || "Erro inesperado no worker de transcrição."));
        };
        const cleanup = () => {
          worker.removeEventListener("message", onMessage);
          worker.removeEventListener("error", onError);
        };
        worker.addEventListener("message", onMessage);
        worker.addEventListener("error", onError);
        // Transfere o buffer (sem cópia) para o worker.
        worker.postMessage(
          { type: "transcribe", audio: samples, model, language },
          [samples.buffer],
        );
      });
    } catch (err) {
      setPhase("error");
      setStatus("");
      setError(err instanceof Error ? err.message : "Ocorreu um erro inesperado.");
    }
  }, [file, busy, getWorker, model, language]);

  const cancel = useCallback(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
    setPhase("idle");
    setStatus("Transcrição cancelada.");
    setDownloadPct(null);
  }, []);

  const copyText = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Não foi possível copiar automaticamente. Seleciona o texto e copia manualmente.");
    }
  }, [text]);

  const updateSegment = (index: number, value: string) => {
    setSegments((prev) => {
      const next = prev.map((seg, i) => (i === index ? { ...seg, text: value } : seg));
      setText(next.map((s) => s.text.trim()).filter(Boolean).join(" "));
      return next;
    });
  };

  const name = file ? baseName(file.name) : "transcricao";
  const longFile = (duration ?? 0) > 30 * 60;
  const bigFile = (file?.size ?? 0) > 200 * 1024 * 1024;
  const selectedModel = MODELS.find((m) => m.id === model);

  return (
    <main>
      <header className="hero">
        <h1>🎙️ Transcrição de Áudio e Vídeo</h1>
        <p>
          Transcreve ficheiros de áudio e vídeo diretamente no teu browser com o
          modelo Whisper. O ficheiro nunca sai do teu dispositivo.
        </p>
        <div className="badges">
          <span className="badge">🔒 100% no browser</span>
          <span className="badge">Sem uploads</span>
          <span className="badge">Sem chaves API</span>
          <span className="badge">Sem custos</span>
        </div>
      </header>

      <section className="card">
        <h2>1. Escolhe o ficheiro</h2>
        <div
          className={`dropzone${dragging ? " dragging" : ""}`}
          role="button"
          tabIndex={0}
          aria-label="Selecionar ficheiro de áudio ou vídeo"
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void pickFile(e.dataTransfer.files?.[0]);
          }}
        >
          <div className="big" aria-hidden>📂</div>
          <p>Arrasta o ficheiro para aqui ou clica para selecionar</p>
          <small>mp3, wav, m4a, ogg, mp4, webm, mov (quando o browser suportar)</small>
        </div>
        <input
          ref={inputRef}
          type="file"
          hidden
          accept="audio/*,video/*,.mp3,.wav,.m4a,.ogg,.oga,.opus,.flac,.aac,.mp4,.webm,.mov,.mkv"
          onChange={(e) => void pickFile(e.target.files?.[0])}
        />

        {file && (
          <div className="fileinfo">
            <span aria-hidden>{file.type.startsWith("video") ? "🎬" : "🎵"}</span>
            <div>
              <div className="name">{file.name}</div>
              <div className="meta">
                {formatBytes(file.size)} · {formatDuration(duration)}
              </div>
            </div>
            <div className="spacer" />
            <button
              className="ghost"
              disabled={busy}
              onClick={() => {
                setFile(null);
                setDuration(null);
                setText("");
                setSegments([]);
                setPhase("idle");
                setStatus("");
                if (inputRef.current) inputRef.current.value = "";
              }}
            >
              Remover
            </button>
          </div>
        )}

        {(longFile || bigFile) && (
          <div className="notice warn" role="alert">
            ⚠️ Ficheiro {longFile ? "longo" : "grande"}: a transcrição no browser pode
            demorar bastante e consumir muita memória, podendo falhar em dispositivos
            mais fracos. Se possível, divide o ficheiro em partes mais curtas ou usa o
            modelo Tiny.
          </div>
        )}

        <div className="controls">
          <label className="field">
            Idioma
            <select
              value={language}
              disabled={busy}
              onChange={(e) => setLanguage(e.target.value as Language)}
            >
              <option value="auto">Automático (detetar)</option>
              <option value="portuguese">Português</option>
              <option value="english">Inglês</option>
              <option value="spanish">Espanhol</option>
            </select>
            <small>Escolher o idioma certo costuma melhorar o resultado.</small>
          </label>

          <label className="field">
            Modelo Whisper
            <select
              value={model}
              disabled={busy}
              onChange={(e) => setModel(e.target.value as ModelId)}
            >
              {MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            <small>{selectedModel?.hint} O modelo é descarregado uma vez e fica em cache.</small>
          </label>
        </div>

        <div className="actions">
          <button className="primary" disabled={!file || busy} onClick={() => void transcribe()}>
            {busy ? "A transcrever…" : "Transcrever"}
          </button>
          {busy && <button onClick={cancel}>Cancelar</button>}
        </div>

        {busy && (
          <div className="progress" aria-live="polite">
            <div className="bar">
              <div
                className={`fill${downloadPct == null || phase === "transcribing" ? " indeterminate" : ""}`}
                style={{ width: `${downloadPct ?? 0}%` }}
              />
            </div>
            <p>
              {status}
              {phase === "downloading" && downloadPct != null
                ? ` Download do modelo: ${downloadPct}%`
                : ""}
            </p>
          </div>
        )}

        {!busy && status && phase !== "error" && (
          <div className="notice info" aria-live="polite">{status}</div>
        )}
        {error && (
          <div className="notice error" role="alert">{error}</div>
        )}

        <p className="hint" style={{ marginTop: 18 }}>
          🔒 Privacidade: o áudio é processado localmente (Web Audio API + Whisper via
          Transformers.js). Nada é enviado para servidores — só o modelo é descarregado
          do Hugging Face na primeira utilização. Ficheiros muito longos podem ser
          lentos e consumir muita memória.
        </p>
      </section>

      {(text || segments.length > 0) && (
        <section className="card">
          <h2>2. Resultado</h2>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="A transcrição aparece aqui…"
            aria-label="Texto transcrito (editável)"
          />
          <div className="actions">
            <button onClick={() => void copyText()} disabled={!text}>
              {copied ? "✅ Copiado!" : "Copiar texto"}
            </button>
            <button
              onClick={() =>
                void downloadDocx(name, file?.name ?? name, text, segments).catch(() =>
                  setError("Não foi possível gerar o documento Word. Tenta novamente."),
                )
              }
              disabled={!text}
            >
              Descarregar Word (.docx)
            </button>
            <button onClick={() => downloadText(`${name}.txt`, text)} disabled={!text}>
              Descarregar .txt
            </button>
            <button
              onClick={() => downloadText(`${name}.srt`, segmentsToSrt(segments), "application/x-subrip")}
              disabled={segments.length === 0}
            >
              Descarregar .srt
            </button>
            <button
              onClick={() => downloadText(`${name}.vtt`, segmentsToVtt(segments), "text/vtt")}
              disabled={segments.length === 0}
            >
              Descarregar .vtt
            </button>
          </div>

          {segments.length > 0 && (
            <>
              <h2 style={{ marginTop: 26 }}>Segmentos com timestamps</h2>
              <p className="hint">
                Editar um segmento atualiza também o texto acima. Os ficheiros .srt/.vtt
                são gerados a partir destes segmentos.
              </p>
              <div className="segments">
                {segments.map((seg, i) => (
                  <div className="segment" key={`${seg.start}-${i}`}>
                    <time>
                      {formatTimestamp(seg.start, ".").slice(3, 12)} →{" "}
                      {formatTimestamp(seg.end, ".").slice(3, 12)}
                    </time>
                    <input
                      value={seg.text}
                      onChange={(e) => updateSegment(i, e.target.value)}
                      aria-label={`Segmento ${i + 1}`}
                    />
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      <footer>
        Feito com Next.js + Whisper (Transformers.js), a correr 100% no browser.
        <br />
        A qualidade depende do modelo e da clareza do áudio — revê sempre o resultado.
      </footer>
    </main>
  );
}
