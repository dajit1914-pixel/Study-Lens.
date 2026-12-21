import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import {
  AlertCircle,
  Camera,
  Loader2,
  RotateCw,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { CameraModal } from "./components/CameraModal";
import { OfflineIndicator } from "./components/OfflineIndicator";
import { PWAInstallButton } from "./components/PWAInstallButton";
import { QuestionBreakdown } from "./components/QuestionBreakdown";
import { SavedAndRecent } from "./components/SavedAndRecent";
import { VideoPlayer } from "./components/VideoPlayer";
import { VideoRow } from "./components/VideoRow";
import type {
  RecentScan,
  SavedVideo,
  StudyAnalysisResult,
  VideoResult,
} from "./types";
import {
  fileToProcessedImage,
  processImageSource,
  rotateProcessedImage,
  urlToProcessedImage,
  type ProcessedImage,
} from "./utils/image";

const SAVED_VIDEOS_KEY = "studylens_saved_videos_v1";
const RECENT_SCANS_KEY = "studylens_recent_scans_v1";

const HERO_IMAGE_URL = "/src/assets/images/hero_study_desk_1797832136190.jpg";

const SAMPLE_PHOTOS = [
  {
    id: "quadratic",
    label: "Quadratic equation",
    subject: "Algebra",
    url: "/src/assets/images/sample_quadratic_problem_1797832135346.jpg",
  },
  {
    id: "photosynthesis",
    label: "Photosynthesis diagram",
    subject: "Biology",
    url: "/src/assets/images/sample_photosynthesis_note_1797832135976.jpg",
  },
];

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveToStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues quietly
  }
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const resultsRef = useRef<HTMLElement | null>(null);

  const [photo, setPhoto] = useState<ProcessedImage | null>(null);
  const [questionText, setQuestionText] = useState("");
  const [note, setNote] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<StudyAnalysisResult | null>(null);

  // Active video playing in the inline theater player above the row
  const [activeVideoList, setActiveVideoList] = useState<VideoResult[]>([]);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);

  const [savedVideos, setSavedVideos] = useState<SavedVideo[]>(() =>
    loadFromStorage<SavedVideo[]>(SAVED_VIDEOS_KEY, [])
  );
  const [recentScans, setRecentScans] = useState<RecentScan[]>(() =>
    loadFromStorage<RecentScan[]>(RECENT_SCANS_KEY, [])
  );

  useEffect(() => {
    saveToStorage(SAVED_VIDEOS_KEY, savedVideos);
  }, [savedVideos]);

  useEffect(() => {
    saveToStorage(RECENT_SCANS_KEY, recentScans);
  }, [recentScans]);

  // Global clipboard paste handler for screenshots
  useEffect(() => {
    const handlePaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            try {
              const processed = await fileToProcessedImage(file);
              setPhoto(processed);
              setError("");
            } catch (err) {
              setError(
                err instanceof Error
                  ? err.message
                  : "Could not read pasted image."
              );
            }
          }
          break;
        }
      }
    };

    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, []);

  const savedIds = useMemo(
    () => new Set(savedVideos.map((v) => v.id)),
    [savedVideos]
  );

  const activeIndex = useMemo(() => {
    if (!activeVideoId) return -1;
    return activeVideoList.findIndex((v) => v.id === activeVideoId);
  }, [activeVideoId, activeVideoList]);

  const activeVideo =
    activeIndex >= 0 ? activeVideoList[activeIndex] : null;

  const triggerFileUpload = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    try {
      const processed = await fileToProcessedImage(file);
      setPhoto(processed);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load that image."
      );
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleCameraCapture = async (dataUrl: string) => {
    setIsCameraOpen(false);
    setError("");
    try {
      const processed = await processImageSource(dataUrl, 0);
      setPhoto(processed);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not process the captured photo."
      );
    }
  };

  const handleRotatePhoto = async () => {
    if (!photo) return;
    try {
      const rotated = await rotateProcessedImage(photo.dataUrl, 90);
      setPhoto(rotated);
    } catch {
      setError("Could not rotate the photo. Please try again.");
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await handleFileChange(file);
    }
  };

  const submitSearch = async (override?: {
    image?: ProcessedImage | null;
    text?: string;
    extraNote?: string;
  }) => {
    const targetPhoto = override?.image !== undefined ? override.image : photo;
    const targetText =
      override?.text !== undefined ? override.text : questionText;
    const targetNote = override?.extraNote !== undefined ? override.extraNote : note;

    if (!targetPhoto && !targetText.trim()) {
      setError("Take a photo, upload an image, or type a question first.");
      return;
    }

    setError("");
    setIsLoading(true);
    setActiveVideoId(null);

    requestAnimationFrame(() => {
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    try {
      const response = await fetch("/api/find-videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: targetPhoto?.base64,
          mimeType: targetPhoto?.mimeType,
          questionText: targetText.trim() || undefined,
          note: targetNote.trim() || undefined,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || "Could not find videos right now.");
      }

      const fullResult: StudyAnalysisResult = {
        ...data,
        previewThumbnail: targetPhoto?.thumbnailDataUrl,
      };

      setResult(fullResult);
      setActiveVideoList(fullResult.videos);

      // Save to recent scans in localStorage (keep up to 12)
      const entry: RecentScan = {
        id: fullResult.id,
        createdAt: fullResult.createdAt,
        topic: fullResult.topic,
        subject: fullResult.subject,
        transcription: fullResult.transcription,
        videoCount: fullResult.videos.length,
        previewThumbnail: targetPhoto?.thumbnailDataUrl,
        result: fullResult,
      };

      setRecentScans((prev) => [entry, ...prev.filter((s) => s.id !== entry.id)].slice(0, 12));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while searching for videos."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoadSample = async (sampleUrl: string) => {
    setError("");
    try {
      const processed = await urlToProcessedImage(sampleUrl);
      setPhoto(processed);
      setQuestionText("");
      await submitSearch({ image: processed, text: "" });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load sample photo."
      );
    }
  };

  const handleToggleSave = (video: VideoResult) => {
    setSavedVideos((prev) => {
      if (prev.some((v) => v.id === video.id)) {
        return prev.filter((v) => v.id !== video.id);
      }
      const next: SavedVideo = {
        ...video,
        savedAt: Date.now(),
        topic: result?.topic || "Study video",
        subject: result?.subject || "General",
      };
      return [next, ...prev];
    });
  };

  const handlePlayFromResult = (video: VideoResult) => {
    if (result) {
      setActiveVideoList(result.videos);
    }
    setActiveVideoId(video.id);
    requestAnimationFrame(() => {
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const handlePlaySaved = (video: SavedVideo) => {
    setActiveVideoList(savedVideos);
    setActiveVideoId(video.id);
    if (!result) {
      setResult({
        id: "saved-playback",
        createdAt: Date.now(),
        detectedType: "concept",
        transcription: video.title,
        subject: video.subject,
        level: "Saved Library",
        topic: video.topic,
        summary: `Playing from your saved videos (${video.channel}).`,
        answerFeedback: "",
        steps: ["Use Previous and Next to step through your saved videos."],
        videos: savedVideos,
        youtubeSearchLinks: [],
      });
    }
    requestAnimationFrame(() => {
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const handleOpenRecent = (scan: RecentScan) => {
    setResult(scan.result);
    setActiveVideoList(scan.result.videos);
    setActiveVideoId(null);
    setError("");
    requestAnimationFrame(() => {
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const handleRemoveSaved = (videoId: string) => {
    setSavedVideos((prev) => prev.filter((v) => v.id !== videoId));
  };

  const handleRemoveRecent = (scanId: string) => {
    setRecentScans((prev) => prev.filter((s) => s.id !== scanId));
  };

  const handleClearRecent = () => {
    setRecentScans([]);
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#0F172A]">
      {/* Hidden file input supporting mobile rear camera fallback & desktop uploads */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => void handleFileChange(e.target.files?.[0])}
      />

      {/* Top Bar Contract: Brand — Nav Links — Primary Action */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-[#F7F9FC]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="#scan"
            className="font-display text-xl font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            StudyLens
          </a>

          <nav
            className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex"
            aria-label="Primary navigation"
          >
            <a
              href="#scan"
              className="transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0"
            >
              Scan
            </a>
            <a
              href="#videos"
              className="transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0"
            >
              Videos
            </a>
            <a
              href="#library"
              className="transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0"
            >
              Library
            </a>
            <a
              href="#how-it-works"
              className="transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
          </nav>

          <button
            type="button"
            onClick={() => setIsCameraOpen(true)}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
          >
            <Camera className="h-4 w-4" />
            Take Photo
          </button>
        </div>
      </header>

      <main>
        {/* Hero & Photo Capture Stage */}
        <section
          id="scan"
          className="mx-auto w-full max-w-6xl px-4 pb-12 pt-8 sm:px-6 sm:pt-12 lg:px-8 lg:pb-16"
        >
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Left column: Headline + capture card */}
            <div className="flex flex-col justify-between lg:col-span-7">
              <div>
                <h1 className="font-display max-w-xl text-[clamp(2.25rem,4.2vw,3.35rem)] font-semibold leading-[1.08] tracking-tight text-slate-900 [text-wrap:balance]">
                  Snap any question. Watch every video in a row.
                </h1>
                <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
                  Take a photo of a homework problem, textbook diagram, or your own worked answer. We read it and line up matching video lessons right here.
                </p>
              </div>

              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={(e) => void handleDrop(e)}
                className={`mt-7 rounded-2xl border bg-white p-5 transition-colors sm:p-6 ${
                  isDragging
                    ? "border-blue-500 bg-blue-50/40 ring-2 ring-blue-100"
                    : "border-slate-200 shadow-sm"
                }`}
              >
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setIsCameraOpen(true)}
                    className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white transition-colors hover:bg-slate-800 sm:flex-none whitespace-nowrap shrink-0"
                  >
                    <Camera className="h-4 w-4" />
                    Take Photo
                  </button>
                  <button
                    type="button"
                    onClick={triggerFileUpload}
                    className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 sm:flex-none whitespace-nowrap shrink-0"
                  >
                    <Upload className="h-4 w-4" />
                    Upload Photo
                  </button>
                  <span className="hidden text-xs text-slate-500 sm:inline">
                    or drag &amp; drop / paste an image
                  </span>
                </div>

                <div className="mt-4 space-y-3">
                  <div>
                    <label
                      htmlFor="question-input"
                      className="sr-only"
                    >
                      Type a question or topic
                    </label>
                    <input
                      id="question-input"
                      type="text"
                      value={questionText}
                      onChange={(e) => setQuestionText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !isLoading) {
                          void submitSearch();
                        }
                      }}
                      placeholder={
                        photo
                          ? "Optional: clarify which question on the page..."
                          : "Or type any question, formula, or topic..."
                      }
                      className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
                    />
                  </div>

                  {(photo || questionText.trim()) && (
                    <div>
                      <label htmlFor="note-input" className="sr-only">
                        Optional study preference
                      </label>
                      <input
                        id="note-input"
                        type="text"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !isLoading) {
                            void submitSearch();
                          }
                        }}
                        placeholder="Optional note (e.g. explain simply, grade 10, check my step 2)"
                        className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                      />
                    </div>
                  )}
                </div>

                {error && (
                  <div
                    role="alert"
                    className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    onClick={() => void submitSearch()}
                    disabled={isLoading || (!photo && !questionText.trim())}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-6 text-sm font-medium text-white shadow-sm transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 whitespace-nowrap shrink-0"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Finding Videos...
                      </>
                    ) : (
                      <>
                        <Search className="h-4 w-4" />
                        Find Videos
                      </>
                    )}
                  </button>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span>Try a sample:</span>
                    {SAMPLE_PHOTOS.map((sample, idx) => (
                      <span key={sample.id} className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleLoadSample(sample.url)}
                          disabled={isLoading}
                          className="font-medium text-blue-700 transition-colors hover:text-blue-900 hover:underline disabled:opacity-50"
                        >
                          {sample.label}
                        </button>
                        {idx < SAMPLE_PHOTOS.length - 1 && (
                          <span aria-hidden="true">·</span>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Right column: Editorial desk image OR live uploaded photo preview */}
            <div className="lg:col-span-5">
              <div className="relative h-full min-h-[280px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 sm:min-h-[340px]">
                {photo ? (
                  <>
                    <img
                      src={photo.dataUrl}
                      alt="Selected study question"
                      className="h-full w-full object-contain bg-slate-900"
                    />
                    <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/80 via-black/45 to-transparent px-4 pb-4 pt-10">
                      <span className="text-xs font-medium text-white">
                        Ready to submit
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleRotatePhoto()}
                          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-white/90 px-2.5 text-xs font-medium text-slate-900 transition-colors hover:bg-white whitespace-nowrap shrink-0"
                        >
                          <RotateCw className="h-3.5 w-3.5" />
                          Rotate
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsCameraOpen(true)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-white/90 px-2.5 text-xs font-medium text-slate-900 transition-colors hover:bg-white whitespace-nowrap shrink-0"
                        >
                          <Camera className="h-3.5 w-3.5" />
                          Retake
                        </button>
                        <button
                          type="button"
                          onClick={() => setPhoto(null)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-white/90 text-slate-900 transition-colors hover:bg-red-50 hover:text-red-700"
                          aria-label="Remove photo"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <img
                      src={HERO_IMAGE_URL}
                      alt="Student notebook with handwritten math and physics diagrams on a sunlit desk"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent" />
                    <div className="absolute bottom-5 left-5 right-5 text-white">
                      <p className="text-sm font-medium leading-snug">
                        Works with printed worksheets, handwritten notes, diagrams, and worked solutions.
                      </p>
                      <p className="mt-1 text-xs text-slate-200">
                        Math · Physics · Chemistry · Biology · History · Languages
                      </p>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Results Section: Inline Player + Horizontal Video Row + Breakdown */}
        <section
          id="videos"
          ref={resultsRef}
          className="scroll-mt-20 mx-auto w-full max-w-6xl px-4 pb-12 sm:px-6 lg:px-8"
        >
          {isLoading ? (
            <div className="space-y-4 border-t border-slate-200 pt-10">
              <div className="flex items-center gap-3">
                <Loader2 className="h-5 w-5 animate-spin text-blue-700" />
                <div>
                  <h2 className="text-xl font-semibold tracking-tight text-slate-900">
                    Reading your question and lining up videos...
                  </h2>
                  <p className="text-sm text-slate-500">
                    Finding real walkthroughs and concept lessons.
                  </p>
                </div>
              </div>

              <div className="flex gap-4 overflow-hidden pt-2">
                {[0, 1, 2, 3].map((slot) => (
                  <div
                    key={slot}
                    className="w-[280px] shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white sm:w-[310px]"
                  >
                    <div className="aspect-video w-full animate-pulse bg-slate-200" />
                    <div className="space-y-2.5 p-4">
                      <div className="h-3 w-24 animate-pulse rounded bg-slate-200" />
                      <div className="h-4 w-full animate-pulse rounded bg-slate-200" />
                      <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : result ? (
            <div className="space-y-8 border-t border-slate-200 pt-10">
              {activeVideo && activeIndex >= 0 && (
                <VideoPlayer
                  video={activeVideo}
                  index={activeIndex}
                  total={activeVideoList.length}
                  isSaved={savedIds.has(activeVideo.id)}
                  onToggleSave={handleToggleSave}
                  onPrev={() => {
                    if (activeIndex > 0) {
                      setActiveVideoId(activeVideoList[activeIndex - 1].id);
                    }
                  }}
                  onNext={() => {
                    if (activeIndex < activeVideoList.length - 1) {
                      setActiveVideoId(activeVideoList[activeIndex + 1].id);
                    }
                  }}
                  onClose={() => setActiveVideoId(null)}
                />
              )}

              <VideoRow
                videos={result.videos}
                activeVideoId={activeVideoId}
                savedIds={savedIds}
                youtubeSearchLinks={result.youtubeSearchLinks}
                topic={result.topic}
                onPlay={handlePlayFromResult}
                onToggleSave={handleToggleSave}
              />

              {result.id !== "saved-playback" && (
                <QuestionBreakdown result={result} />
              )}
            </div>
          ) : (
            <div
              id="how-it-works"
              className="grid grid-cols-1 gap-8 border-t border-slate-200 pt-10 md:grid-cols-3"
            >
              <div>
                <p className="font-mono text-xs font-medium text-blue-700 tabular-nums">
                  01
                </p>
                <h2 className="mt-2 text-lg font-semibold text-slate-900">
                  Snap or upload
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  Use your camera on a notebook page, drop in a screenshot, or type any question directly.
                </p>
              </div>
              <div>
                <p className="font-mono text-xs font-medium text-blue-700 tabular-nums">
                  02
                </p>
                <h2 className="mt-2 text-lg font-semibold text-slate-900">
                  We read the exact problem
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  Whether it is a question or your own worked answer, we pull out the topic, key steps, and feedback.
                </p>
              </div>
              <div>
                <p className="font-mono text-xs font-medium text-blue-700 tabular-nums">
                  03
                </p>
                <h2 className="mt-2 text-lg font-semibold text-slate-900">
                  Watch videos in a row
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  Every matching lesson lines up side by side so you can watch walkthroughs back to back and save your favorites.
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Saved Videos & Recent Scans Library */}
        <SavedAndRecent
          savedVideos={savedVideos}
          recentScans={recentScans}
          onPlaySaved={handlePlaySaved}
          onRemoveSaved={handleRemoveSaved}
          onOpenRecent={handleOpenRecent}
          onRemoveRecent={handleRemoveRecent}
          onClearRecent={handleClearRecent}
        />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <span className="font-display text-sm font-semibold text-slate-900">
              StudyLens
            </span>
            <span aria-hidden="true">·</span>
            <span>Snap a photo. Watch matching video lessons in a row.</span>
          </div>
          <PWAInstallButton />
        </div>
      </footer>

      <CameraModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCapture={(dataUrl) => void handleCameraCapture(dataUrl)}
        onFallbackUpload={triggerFileUpload}
      />

      <OfflineIndicator />
    </div>
  );
}
