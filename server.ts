import "dotenv/config";
import express, { type Request, type Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import type { DetectedType, SearchQueryLink, StudyAnalysisResult, VideoResult } from "./src/types.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

interface AnalysisPayload {
  detectedType: DetectedType;
  transcription: string;
  subject: string;
  level: string;
  topic: string;
  summary: string;
  answerFeedback: string;
  steps: string[];
  searchQueries: string[];
}

interface CitationItem {
  url: string;
  title?: string;
  kind: "direct" | "concept";
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 2): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      const isRetryable = status === 429 || (typeof status === "number" && status >= 500);
      if (!isRetryable || i === attempts - 1) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * Math.pow(2, i)));
    }
  }
  throw lastError;
}

function extractYouTubeId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();

    if (host === "youtu.be") {
      const id = parsed.pathname.split("/").filter(Boolean)[0];
      return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }

    if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
      if (parsed.pathname === "/watch") {
        const v = parsed.searchParams.get("v");
        return v && /^[A-Za-z0-9_-]{11}$/.test(v) ? v : null;
      }
      const match = parsed.pathname.match(/^\/(embed|shorts|live|v)\/([A-Za-z0-9_-]{11})/);
      if (match) {
        return match[2];
      }
    }
    return null;
  } catch {
    return null;
  }
}

function isEducationalVideoPage(rawUrl: string): { isValid: boolean; source: string } {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();

    if (host.includes("khanacademy.org") && parsed.pathname.includes("/v/")) {
      return { isValid: true, source: "Khan Academy" };
    }
    if (host.includes("vimeo.com") && /^\/\d+/.test(parsed.pathname)) {
      return { isValid: true, source: "Vimeo" };
    }
    if (host.includes("ted.com") && parsed.pathname.includes("/talks/")) {
      return { isValid: true, source: "TED" };
    }
    if (host.includes("ed.ted.com") && parsed.pathname.includes("/lessons/")) {
      return { isValid: true, source: "TED-Ed" };
    }
    if (host.includes("dailymotion.com") && parsed.pathname.includes("/video/")) {
      return { isValid: true, source: "Dailymotion" };
    }
    if (host.includes("brightstorm.com") && parsed.pathname.length > 5) {
      return { isValid: true, source: "Brightstorm" };
    }
    return { isValid: false, source: host };
  } catch {
    return { isValid: false, source: "Web" };
  }
}

function extractCitations(interaction: { steps?: Array<Record<string, unknown>> }, kind: "direct" | "concept"): CitationItem[] {
  const results: CitationItem[] = [];
  const steps = interaction.steps ?? [];

  for (const step of steps) {
    if (step.type === "model_output" && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (block.type === "text" && Array.isArray(block.annotations)) {
          for (const ann of block.annotations as Array<Record<string, unknown>>) {
            if (ann.type === "url_citation" && typeof ann.url === "string" && ann.url.startsWith("http")) {
              results.push({
                url: ann.url,
                title: typeof ann.title === "string" ? ann.title : undefined,
                kind,
              });
            }
          }
        }
      }
    }
  }

  return results;
}

function extractUrlsFromText(text: string | undefined, kind: "direct" | "concept"): CitationItem[] {
  if (!text) return [];
  const matches = text.match(/https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?v=[A-Za-z0-9_-]{11}|shorts\/[A-Za-z0-9_-]{11}|embed\/[A-Za-z0-9_-]{11})|youtu\.be\/[A-Za-z0-9_-]{11})/g);
  if (!matches) return [];
  return matches.map((url) => ({ url, kind }));
}

function cleanVideoTitle(title: string | undefined, fallback: string): string {
  if (!title) return fallback;
  const cleaned = title
    .replace(/\s*-\s*YouTube$/i, "")
    .replace(/\s*\|\s*YouTube$/i, "")
    .trim();
  return cleaned || fallback;
}

async function fetchYouTubeOEmbed(videoId: string): Promise<{
  ok: boolean;
  title?: string;
  author?: string;
  status?: number;
}> {
  const url = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`;
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(3500),
      headers: { "User-Agent": "StudyLens/1.0" },
    });
    if (!res.ok) {
      return { ok: false, status: res.status };
    }
    const data = (await res.json()) as { title?: string; author_name?: string };
    return {
      ok: true,
      title: data.title,
      author: data.author_name,
      status: res.status,
    };
  } catch {
    // Network unreachable or timeout — let caller fall back gracefully
    return { ok: false, status: 0 };
  }
}

async function runVideoSearch(prompt: string, kind: "direct" | "concept"): Promise<CitationItem[]> {
  try {
    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: "gemini-helium",
        input: prompt,
        system_instruction:
          "You find real, helpful educational video lessons on YouTube, Khan Academy, and TED-Ed for students. Return exact video watch URLs from search results. Prefer clear teachers and step-by-step walkthroughs.",
        tools: [{ type: "google_search" }],
        store: false,
      })
    );

    const fromAnnotations = extractCitations(
      interaction as unknown as { steps?: Array<Record<string, unknown>> },
      kind
    );
    const fromText = extractUrlsFromText(interaction.output_text, kind);
    return [...fromAnnotations, ...fromText];
  } catch (err) {
    console.error(`Search batch (${kind}) error:`, err);
    return [];
  }
}

async function analyzeAndFindVideos(params: {
  imageBase64?: string;
  mimeType?: string;
  questionText?: string;
  note?: string;
}): Promise<StudyAnalysisResult> {
  const { imageBase64, mimeType, questionText, note } = params;

  const inputBlocks: Array<
    | { type: "image"; mime_type: string; data: string }
    | { type: "text"; text: string }
  > = [];

  if (imageBase64 && mimeType) {
    inputBlocks.push({
      type: "image",
      mime_type: mimeType === "image/jpg" ? "image/jpeg" : mimeType,
      data: imageBase64,
    });
  }

  const textParts: string[] = [
    "Analyze this student study item carefully. It may be a photo of a homework question, textbook problem, handwritten answer, diagram, formula, or a typed query.",
    "1. Accurately transcribe the exact question or answer visible (fix formatting cleanly so math equations are readable in plain text, e.g., 2x^2 - 7x + 3 = 0).",
    "2. Identify detectedType: 'answer' if the image primarily shows a student's worked solution/answer to check, 'question' if it shows a problem to solve, or 'concept' if it shows notes/diagram/definition.",
    "3. If detectedType is 'answer', give brief encouraging answerFeedback explaining whether it looks correct or where a mistake might be. Otherwise leave answerFeedback empty.",
    "4. Provide 3 to 5 concise, crystal-clear step-by-step notes so the student can follow along with the videos.",
    "5. Produce 4 specific video search queries designed to find the best YouTube tutorials for this exact question and underlying concept.",
  ];

  if (questionText?.trim()) {
    textParts.push(`Student's typed question/context: "${questionText.trim()}"`);
  }
  if (note?.trim()) {
    textParts.push(`Student's extra request: "${note.trim()}"`);
  }

  inputBlocks.push({
    type: "text",
    text: textParts.join("\n"),
  });

  const analysisInteraction = await withRetry(() =>
    ai.interactions.create({
      model: "gemini-helium",
      input: inputBlocks,
      system_instruction:
        "You are an expert, friendly tutor helping students understand any school or college topic through video lessons. Keep explanations concise, accurate, and easy to scan.",
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            detectedType: {
              type: "string",
              enum: ["question", "answer", "concept"],
            },
            transcription: { type: "string" },
            subject: { type: "string" },
            level: { type: "string" },
            topic: { type: "string" },
            summary: { type: "string" },
            answerFeedback: { type: "string" },
            steps: {
              type: "array",
              items: { type: "string" },
            },
            searchQueries: {
              type: "array",
              items: { type: "string" },
            },
          },
          required: [
            "detectedType",
            "transcription",
            "subject",
            "level",
            "topic",
            "summary",
            "answerFeedback",
            "steps",
            "searchQueries",
          ],
        },
      },
    })
  );

  const rawJson = analysisInteraction.output_text?.trim();
  if (!rawJson) {
    throw new Error("Could not read the question from your submission. Please try a clearer photo or add text.");
  }

  let parsed: AnalysisPayload;
  try {
    parsed = JSON.parse(rawJson) as AnalysisPayload;
  } catch {
    throw new Error("Received an unexpected format while reading the question. Please try again.");
  }

  const safeQueries = Array.isArray(parsed.searchQueries)
    ? parsed.searchQueries.filter((q) => typeof q === "string" && q.trim().length > 0).slice(0, 4)
    : [];

  const primaryQuery = safeQueries[0] || parsed.topic || parsed.transcription.slice(0, 80);
  const secondaryQuery = safeQueries[1] || `${parsed.subject} ${parsed.topic} explained`;
  const noteSuffix = note?.trim() ? ` (${note.trim()})` : "";

  // Run 2 parallel grounded searches for a full row of real educational videos
  const [directCitations, conceptCitations] = await Promise.all([
    runVideoSearch(
      `Find 6 real YouTube tutorial videos that solve or explain this exact ${parsed.subject} problem: "${parsed.transcription}". Search query hint: ${primaryQuery}${noteSuffix}. List each video with its title, channel name, and exact youtube.com/watch?v= link.`,
      "direct"
    ),
    runVideoSearch(
      `Find 6 real YouTube or Khan Academy or TED-Ed lesson videos explaining the ${parsed.subject} (${parsed.level}) concept: "${parsed.topic}". Search hint: ${secondaryQuery}${noteSuffix}. Include well-known teachers and exact video URLs.`,
      "concept"
    ),
  ]);

  const seenYouTubeIds = new Set<string>();
  const seenOtherUrls = new Set<string>();

  const candidateYouTube: Array<{ videoId: string; title?: string; kind: "direct" | "concept" }> = [];
  const candidateOther: Array<{ url: string; title?: string; source: string; kind: "direct" | "concept" }> = [];

  for (const item of [...directCitations, ...conceptCitations]) {
    const ytId = extractYouTubeId(item.url);
    if (ytId) {
      if (!seenYouTubeIds.has(ytId)) {
        seenYouTubeIds.add(ytId);
        candidateYouTube.push({ videoId: ytId, title: item.title, kind: item.kind });
      }
      continue;
    }

    const other = isEducationalVideoPage(item.url);
    if (other.isValid) {
      const normalized = item.url.split("#")[0];
      if (!seenOtherUrls.has(normalized)) {
        seenOtherUrls.add(normalized);
        candidateOther.push({
          url: normalized,
          title: item.title,
          source: other.source,
          kind: item.kind,
        });
      }
    }
  }

  // Verify real YouTube video titles & channels via oEmbed in parallel (up to 12)
  const ytSlice = candidateYouTube.slice(0, 12);
  const oembedChecks = await Promise.all(
    ytSlice.map(async (item) => {
      const info = await fetchYouTubeOEmbed(item.videoId);
      return { item, info };
    })
  );

  const videos: VideoResult[] = [];
  for (const { item, info } of oembedChecks) {
    // Filter out definitely missing/private/deleted videos (404 / 401 / 403 / 400)
    if (!info.ok && info.status && info.status >= 400 && info.status < 500) {
      continue;
    }

    const title = cleanVideoTitle(
      info.title || item.title,
      `${parsed.topic} — Video Lesson`
    );

    videos.push({
      id: `yt-${item.videoId}`,
      videoId: item.videoId,
      title,
      channel: info.author || "YouTube Creator",
      source: "YouTube",
      watchUrl: `https://www.youtube.com/watch?v=${item.videoId}`,
      embedUrl: `https://www.youtube.com/embed/${item.videoId}?rel=0`,
      thumbnailUrl: `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`,
      kind: item.kind,
      embeddable: true,
    });
  }

  // Add non-YouTube reputable video lessons (Khan Academy, TED-Ed, Vimeo)
  for (const item of candidateOther.slice(0, 4)) {
    videos.push({
      id: `web-${Buffer.from(item.url).toString("base64url").slice(0, 16)}`,
      title: cleanVideoTitle(item.title, `${parsed.topic} (${item.source})`),
      channel: item.source,
      source: item.source,
      watchUrl: item.url,
      kind: item.kind,
      embeddable: false,
    });
  }

  const fallbackQueries = safeQueries.length > 0 ? safeQueries : [primaryQuery, secondaryQuery];
  const youtubeSearchLinks: SearchQueryLink[] = fallbackQueries.map((query) => ({
    label: query,
    query,
    url: `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
  }));

  return {
    id: `scan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
    detectedType: parsed.detectedType,
    transcription: parsed.transcription,
    subject: parsed.subject,
    level: parsed.level,
    topic: parsed.topic,
    summary: parsed.summary,
    answerFeedback: parsed.answerFeedback || "",
    steps: Array.isArray(parsed.steps) ? parsed.steps.slice(0, 6) : [],
    videos,
    youtubeSearchLinks,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post("/api/find-videos", async (req: Request, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: "Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets.",
      });
      return;
    }

    const body = req.body as {
      imageBase64?: unknown;
      mimeType?: unknown;
      questionText?: unknown;
      note?: unknown;
    };

    const rawImage = typeof body.imageBase64 === "string" ? body.imageBase64.trim() : "";
    const rawMime = typeof body.mimeType === "string" ? body.mimeType.trim().toLowerCase() : "image/jpeg";
    const questionText = typeof body.questionText === "string" ? body.questionText.trim().slice(0, 1000) : "";
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 300) : "";

    if (!rawImage && !questionText) {
      res.status(400).json({
        error: "Please take a photo, upload an image, or type your question first.",
      });
      return;
    }

    let cleanedBase64: string | undefined;
    let validMime: string | undefined;

    if (rawImage) {
      // Strip optional data URL prefix safely
      const dataUrlMatch = rawImage.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (dataUrlMatch) {
        validMime = dataUrlMatch[1].toLowerCase();
        cleanedBase64 = dataUrlMatch[2];
      } else {
        validMime = rawMime;
        cleanedBase64 = rawImage;
      }

      if (!ALLOWED_MIME_TYPES.has(validMime)) {
        res.status(400).json({
          error: "Unsupported image format. Please use JPG, PNG, WebP, or GIF.",
        });
        return;
      }

      // Guard against oversized payloads (~10MB raw image)
      if (cleanedBase64.length > 14_000_000) {
        res.status(400).json({
          error: "That image is too large. Please upload a smaller photo.",
        });
        return;
      }
    }

    try {
      const result = await analyzeAndFindVideos({
        imageBase64: cleanedBase64,
        mimeType: validMime,
        questionText: questionText || undefined,
        note: note || undefined,
      });

      res.json(result);
    } catch (err: unknown) {
      console.error("POST /api/find-videos failed:", err);
      const status = (err as { status?: number })?.status;
      const message = err instanceof Error ? err.message : "Failed to analyze your question.";

      if (status === 403 || status === 400 && message.toLowerCase().includes("api key")) {
        res.status(status).json({
          error: "Could not authenticate with Gemini. Please check your GEMINI_API_KEY in Settings > Secrets.",
        });
        return;
      }

      if (status === 429) {
        res.status(429).json({
          error: "Too many requests right now. Please wait a moment and try again.",
        });
        return;
      }

      res.status(500).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`StudyLens server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
