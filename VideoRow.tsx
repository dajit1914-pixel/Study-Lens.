import { useRef, useState } from "react";
import {
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  LayoutGrid,
  Play,
  Rows3,
} from "lucide-react";
import type { SearchQueryLink, VideoResult } from "../types";

interface VideoCardProps {
  video: VideoResult;
  index: number;
  isActive: boolean;
  isSaved: boolean;
  layout: "row" | "grid";
  onPlay: (video: VideoResult) => void;
  onToggleSave: (video: VideoResult) => void;
}

function VideoCard({
  video,
  index,
  isActive,
  isSaved,
  layout,
  onPlay,
  onToggleSave,
}: VideoCardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <article
      className={`group flex flex-col overflow-hidden rounded-xl border bg-white transition-all duration-200 ${
        layout === "row"
          ? "w-[280px] shrink-0 snap-start sm:w-[310px] lg:w-[324px]"
          : "w-full"
      } ${
        isActive
          ? "border-blue-600 ring-2 ring-blue-100"
          : "border-slate-200 hover:border-slate-300 hover:shadow-md"
      }`}
    >
      <button
        type="button"
        onClick={() => onPlay(video)}
        className="relative block aspect-video w-full overflow-hidden bg-slate-900 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
        aria-label={`Play ${video.title}`}
      >
        {video.thumbnailUrl && !imgFailed ? (
          <img
            src={video.thumbnailUrl}
            alt={video.title}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full flex-col justify-between bg-gradient-to-br from-slate-800 via-slate-900 to-blue-950 p-4 text-white">
            <span className="font-mono text-xs text-slate-300 tabular-nums">
              {video.source}
            </span>
            <p className="line-clamp-2 text-sm font-semibold leading-snug text-white">
              {video.title}
            </p>
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />

        <div className="absolute inset-0 flex items-center justify-center">
          <span
            className={`inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/95 text-slate-900 shadow-lg transition-transform duration-200 group-hover:scale-105 ${
              isActive ? "bg-blue-600 text-white" : ""
            }`}
          >
            <Play className="h-5 w-5 translate-x-0.5 fill-current" />
          </span>
        </div>

        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-xs font-medium text-white">
          <span className="font-mono tabular-nums">
            {String(index + 1).padStart(2, "0")}
          </span>
          <span>{isActive ? "Playing" : video.source}</span>
        </div>
      </button>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <span className="truncate">{video.channel}</span>
            <span aria-hidden="true">·</span>
            <span className="shrink-0">
              {video.kind === "direct" ? "Walkthrough" : "Concept"}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onPlay(video)}
            className="mt-1.5 line-clamp-2 text-left text-[15px] font-semibold leading-snug text-slate-900 transition-colors hover:text-blue-700"
          >
            {video.title}
          </button>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => onToggleSave(video)}
            className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              isSaved
                ? "text-blue-700"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {isSaved ? (
              <>
                <BookmarkCheck className="h-3.5 w-3.5" />
                Saved
              </>
            ) : (
              <>
                <Bookmark className="h-3.5 w-3.5" />
                Save
              </>
            )}
          </button>

          <a
            href={video.watchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            Open
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </article>
  );
}

interface VideoRowProps {
  videos: VideoResult[];
  activeVideoId: string | null;
  savedIds: Set<string>;
  youtubeSearchLinks: SearchQueryLink[];
  topic: string;
  onPlay: (video: VideoResult) => void;
  onToggleSave: (video: VideoResult) => void;
}

export function VideoRow({
  videos,
  activeVideoId,
  savedIds,
  youtubeSearchLinks,
  topic,
  onPlay,
  onToggleSave,
}: VideoRowProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [layout, setLayout] = useState<"row" | "grid">("row");
  const [filter, setFilter] = useState<"all" | "direct" | "concept">("all");

  const directCount = videos.filter((v) => v.kind === "direct").length;
  const conceptCount = videos.filter((v) => v.kind === "concept").length;

  const filteredVideos = videos.filter((v) => {
    if (filter === "all") return true;
    return v.kind === filter;
  });

  const scrollRow = (direction: "left" | "right") => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = Math.max(320, el.clientWidth * 0.78);
    el.scrollBy({
      left: direction === "left" ? -distance : distance,
      behavior: "smooth",
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
            Videos for this question
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 tabular-nums">
            {filteredVideos.length}{" "}
            {filteredVideos.length === 1 ? "video" : "videos"} lined up
            {topic ? ` · ${topic}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {videos.length > 0 && (
            <div
              className="inline-flex items-center rounded-lg bg-slate-100 p-1"
              role="group"
              aria-label="Filter videos"
            >
              <button
                type="button"
                onClick={() => setFilter("all")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  filter === "all"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                All ({videos.length})
              </button>
              {directCount > 0 && (
                <button
                  type="button"
                  onClick={() => setFilter("direct")}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    filter === "direct"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Walkthroughs ({directCount})
                </button>
              )}
              {conceptCount > 0 && (
                <button
                  type="button"
                  onClick={() => setFilter("concept")}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    filter === "concept"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Concepts ({conceptCount})
                </button>
              )}
            </div>
          )}

          {filteredVideos.length > 0 && (
            <div className="inline-flex items-center rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setLayout("row")}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                  layout === "row"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-900"
                }`}
                aria-label="Show videos in a row"
                title="Row view"
              >
                <Rows3 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setLayout("grid")}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                  layout === "grid"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-900"
                }`}
                aria-label="Show videos in a grid"
                title="Grid view"
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
            </div>
          )}

          {layout === "row" && filteredVideos.length > 2 && (
            <div className="hidden items-center gap-1.5 sm:flex">
              <button
                type="button"
                onClick={() => scrollRow("left")}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50"
                aria-label="Scroll videos left"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollRow("right")}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50"
                aria-label="Scroll videos right"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {filteredVideos.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          <h3 className="text-base font-semibold text-slate-900">
            No direct video links matched that exact photo
          </h3>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-slate-600">
            Open any of these tailored searches to watch matching video lessons on YouTube right away:
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            {youtubeSearchLinks.map((link) => (
              <a
                key={link.url}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
              >
                <span>{link.label}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
            ))}
          </div>
        </div>
      ) : layout === "row" ? (
        <div
          ref={scrollRef}
          className="video-row-scroll flex snap-x snap-mandatory gap-4 overflow-x-auto pb-4 pt-1"
        >
          {filteredVideos.map((video, idx) => (
            <VideoCard
              key={video.id}
              video={video}
              index={idx}
              isActive={activeVideoId === video.id}
              isSaved={savedIds.has(video.id)}
              layout="row"
              onPlay={onPlay}
              onToggleSave={onToggleSave}
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredVideos.map((video, idx) => (
            <VideoCard
              key={video.id}
              video={video}
              index={idx}
              isActive={activeVideoId === video.id}
              isSaved={savedIds.has(video.id)}
              layout="grid"
              onPlay={onPlay}
              onToggleSave={onToggleSave}
            />
          ))}
        </div>
      )}
    </div>
  );
}
