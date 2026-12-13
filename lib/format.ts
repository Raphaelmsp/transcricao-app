import type { Segment } from "./types";

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(unit === 0 ? 0 : 1).replace(".", ",")} ${units[unit]}`;
}

export function formatDuration(seconds: number | null): string {
  if (seconds == null || !Number.isFinite(seconds)) return "duração desconhecida";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** 00:01:23,456 (SRT) ou 00:01:23.456 (VTT) */
export function formatTimestamp(seconds: number, separator: "," | "."): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  const total = Math.floor(safe) + (ms === 1000 ? 1 : 0);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number, len = 2) => String(n).padStart(len, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}${separator}${pad(ms === 1000 ? 0 : ms, 3)}`;
}

export function segmentsToSrt(segments: Segment[]): string {
  return (
    segments
      .map(
        (seg, i) =>
          `${i + 1}\n${formatTimestamp(seg.start, ",")} --> ${formatTimestamp(seg.end, ",")}\n${seg.text.trim()}`,
      )
      .join("\n\n") + "\n"
  );
}

export function segmentsToVtt(segments: Segment[]): string {
  return (
    "WEBVTT\n\n" +
    segments
      .map(
        (seg) =>
          `${formatTimestamp(seg.start, ".")} --> ${formatTimestamp(seg.end, ".")}\n${seg.text.trim()}`,
      )
      .join("\n\n") +
    "\n"
  );
}

export function downloadText(filename: string, content: string, mime = "text/plain") {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function baseName(filename: string): string {
  return filename.replace(/\.[^.]+$/, "") || "transcricao";
}
