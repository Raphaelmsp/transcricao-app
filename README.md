# 🎙️ Transcrição de Áudio e Vídeo

App web que transcreve ficheiros de áudio e vídeo **diretamente no browser**,
usando o modelo [Whisper](https://github.com/openai/whisper) através de
[Transformers.js](https://huggingface.co/docs/transformers.js)
(`@huggingface/transformers`).

- 🔒 **Privacidade total** — o ficheiro nunca sai do dispositivo; não há uploads.
- 💸 **Sem custos e sem chaves API** — não é preciso nenhuma conta nem chave.
- 🌍 Idiomas: deteção automática, português, inglês e espanhol (o Whisper suporta muitos mais).
- 📝 Resultado editável, com timestamps por segmento.
- ⬇️ Exportação para Word (`.docx`, com timestamps), `.txt`, `.srt` e `.vtt` (legendas).
- 🎚️ Modelos à escolha: Tiny (rápido), Base (recomendado) e Small (melhor qualidade).

## Como funciona

1. O ficheiro é descodificado no browser com a Web Audio API
   (`decodeAudioData`) e convertido para mono a 16 kHz.
2. Um Web Worker corre o Whisper (WebAssembly) sobre o áudio, em blocos de
   30 segundos, devolvendo o texto e os timestamps por segmento.
3. Na primeira utilização, o modelo escolhido é descarregado do Hugging Face
   Hub e fica em cache no browser — nas utilizações seguintes arranca logo.

Formatos aceites: mp3, wav, m4a, ogg, mp4, webm e mov — **desde que o browser
consiga descodificar o contentor/codec**. Na prática, mp3/wav/m4a/ogg funcionam
em todo o lado; mp4/webm na maioria dos browsers modernos; mov e alguns codecs
de vídeo podem falhar. Nesse caso, converte o ficheiro para mp3/wav (por
exemplo com o [ffmpeg](https://ffmpeg.org/): `ffmpeg -i video.mov -vn audio.mp3`).

## Executar localmente

Requisitos: Node.js 18.18 ou superior.

```bash
npm install
npm run dev
```

Abre <http://localhost:3000>.

Outros comandos:

```bash
npm run build      # build de produção
npm run start      # servir o build de produção
npm run typecheck  # verificar tipos TypeScript
npm run lint       # ESLint
```

## Publicar no GitHub

```bash
git init
git add .
git commit -m "App de transcrição de áudio e vídeo"
git branch -M main
git remote add origin https://github.com/<o-teu-utilizador>/<o-teu-repo>.git
git push -u origin main
```

> Cria primeiro o repositório vazio no GitHub (sem README), para o `push` não
> entrar em conflito.

## Deploy na Vercel

A app é um projeto Next.js normal, sem variáveis de ambiente — o deploy é direto:

**Opção A — pelo site (recomendado)**

1. Entra em [vercel.com](https://vercel.com) e faz login com a conta GitHub.
2. **Add New → Project** e importa o repositório.
3. A Vercel deteta o Next.js automaticamente — não é preciso alterar nada
   (framework: Next.js, build: `npm run build`).
4. Clica em **Deploy**. A partir daí, cada `git push` para `main` faz um novo deploy.

**Opção B — pela linha de comandos**

```bash
npm i -g vercel
vercel        # deploy de preview
vercel --prod # deploy de produção
```

Não são necessárias variáveis de ambiente, chaves API nem serviços pagos: todo
o processamento acontece no browser de quem usa a app. A Vercel só serve os
ficheiros estáticos/JS da app.

## Privacidade

- O áudio/vídeo é processado **localmente** e nunca é enviado para nenhum servidor.
- A única ligação externa é o download do modelo Whisper a partir do
  Hugging Face Hub, na primeira utilização de cada modelo (fica em cache).
- Não há analytics, cookies de rastreio nem contas de utilizador.

## Limitações conhecidas

- **Velocidade**: a transcrição no browser (WebAssembly) é mais lenta do que
  num servidor com GPU. Como referência grosseira, o modelo Base pode demorar
  uma fração significativa da duração do ficheiro; o Small é bastante mais lento.
- **Ficheiros longos**: ficheiros muito longos (ex.: > 30–60 min) podem demorar
  muito e consumir muita memória, podendo falhar em telemóveis ou computadores
  mais fracos. Se acontecer, divide o ficheiro em partes ou usa o modelo Tiny.
- **Qualidade**: o Tiny/Base são modelos pequenos — em português podem cometer
  erros, sobretudo com ruído, sotaques fortes ou várias pessoas a falar ao
  mesmo tempo. Revê sempre o resultado; o texto e os segmentos são editáveis.
- **Formatos**: dependem dos codecs que o browser suporta (ver acima). Vídeo
  só contribui com a faixa de áudio.
- **Primeira utilização**: é preciso internet para descarregar o modelo
  (Tiny ~40 MB, Base ~80 MB, Small ~250 MB, valores aproximados em quantização
  de 8 bits). Depois fica em cache, mas limpar os dados do browser obriga a
  descarregar outra vez.

## Estrutura do projeto

```
app/
  layout.tsx        Layout e metadados
  page.tsx          Interface (drag-and-drop, controlos, resultado)
  globals.css       Estilos
lib/
  audio.ts          Descodificação e resample para 16 kHz mono (Web Audio API)
  transcribe.worker.ts  Web Worker com o Whisper (Transformers.js)
  format.ts         Formatação e exportação .txt/.srt/.vtt
  docx.ts           Exportação para Word (.docx)
  types.ts          Tipos e lista de modelos
```

## Tecnologia

- [Next.js](https://nextjs.org/) (App Router, TypeScript)
- [@huggingface/transformers](https://www.npmjs.com/package/@huggingface/transformers) (Transformers.js)
- Modelos `Xenova/whisper-tiny`, `Xenova/whisper-base` e `Xenova/whisper-small`
