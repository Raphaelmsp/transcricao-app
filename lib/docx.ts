import { formatTimestamp } from "./format";
import type { Segment } from "./types";

/**
 * Gera e descarrega um documento Word (.docx) com a transcrição.
 * A biblioteca `docx` é importada dinamicamente para não pesar
 * no carregamento inicial da página.
 */
export async function downloadDocx(
  filenameBase: string,
  sourceName: string,
  text: string,
  segments: Segment[],
): Promise<void> {
  const { Document, HeadingLevel, Packer, Paragraph, TextRun } = await import("docx");

  const children: InstanceType<typeof Paragraph>[] = [
    new Paragraph({
      text: `Transcrição — ${sourceName}`,
      heading: HeadingLevel.HEADING_1,
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `Gerado em ${new Date().toLocaleString("pt-PT")} · transcricao-app`,
          italics: true,
          color: "666666",
          size: 20,
        }),
      ],
      spacing: { after: 300 },
    }),
  ];

  if (segments.length > 0) {
    for (const seg of segments) {
      const stamp = formatTimestamp(seg.start, ".").slice(0, 8);
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: `[${stamp}] `, bold: true, color: "2563EB" }),
            new TextRun({ text: seg.text.trim() }),
          ],
          spacing: { after: 160 },
        }),
      );
    }
  } else {
    for (const line of text.split(/\n+/).map((l) => l.trim()).filter(Boolean)) {
      children.push(new Paragraph({ text: line, spacing: { after: 160 } }));
    }
  }

  const doc = new Document({
    creator: "transcricao-app",
    title: `Transcrição — ${sourceName}`,
    sections: [{ children }],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filenameBase}.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
