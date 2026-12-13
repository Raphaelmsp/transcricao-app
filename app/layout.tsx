import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Transcrição de Áudio e Vídeo",
  description:
    "Transcreve áudio e vídeo diretamente no browser com o Whisper. Sem uploads, sem chaves API, sem custos.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt">
      <body>{children}</body>
    </html>
  );
}
