import { useState } from "react";
import { Bookmark, Clock, ExternalLink, Play, Trash2 } from "lucide-react";
import type { RecentScan, SavedVideo } from "../types";

interface SavedAndRecentProps {
  savedVideos: SavedVideo[];
  recentScans: RecentScan[];
  onPlaySaved: (video: SavedVideo) => void;
  onRemoveSaved: (videoId: string) => void;
  onOpenRecent: (scan: RecentScan) => void;
  onRemoveRecent: (scanId: string) => void;
  onClearRecent: () => void;
}

function formatShortDate(timestamp: number): string {
  const diffMin = Math.floor((Date.now() - timestamp) / 60000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function SavedAndRecent({
  savedVideos,
  recentScans,
  onPlaySaved,
  onRemoveSaved,
  onOpenRecent,
  onRemoveRecent,
  onClearRecent,
}: SavedAndRecentProps) {
  const [activeTab, setActiveTab] = useState<"saved" | "recent">("recent");

  return (
    <section
      id="library"
      className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 lg:px-8"
    >
      <div className="flex flex-col gap-4 border-t border-slate-200 pt-10 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
            Your study library
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Revisit scanned questions and bookmarked videos anytime on this device.
          </p>
        </div>

        <div className="inline-flex items-center self-start rounded-lg bg-slate-100 p-1 sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab("recent")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === "recent"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            Recent ({recentScans.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("saved")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === "saved"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            Saved ({savedVideos.length})
          </button>
        </div>
      </div>

      {activeTab === "recent" ? (
        <div id="recent" className="mt-6">
          {recentScans.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center">
              <p className="text-sm font-medium text-slate-800">
                No scanned questions yet
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Take a photo or try one of the sample questions above to build your history.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClearRecent}
                  className="text-xs font-medium text-slate-500 transition-colors hover:text-red-600"
                >
                  Clear recent scans
                </button>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {recentScans.map((scan) => (
                  <article
                    key={scan.id}
                    className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-all hover:border-slate-300 hover:shadow-md"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenRecent(scan)}
                      className="flex flex-1 flex-col text-left"
                    >
                      {scan.previewThumbnail && (
                        <div className="aspect-[16/9] w-full overflow-hidden bg-slate-100">
                          <img
                            src={scan.previewThumbnail}
                            alt={scan.topic}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        </div>
                      )}
                      <div className="flex-1 p-4">
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                          <span>{scan.subject}</span>
                          <span aria-hidden="true">·</span>
                          <span>{scan.videoCount} videos</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatShortDate(scan.createdAt)}</span>
                        </div>
                        <h3 className="mt-1.5 line-clamp-1 text-sm font-semibold text-slate-900 group-hover:text-blue-700">
                          {scan.topic}
                        </h3>
                        <p className="mt-1 line-clamp-2 font-mono text-xs text-slate-500">
                          {scan.transcription}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => onOpenRecent(scan)}
                        className="text-xs font-medium text-blue-700 hover:text-blue-800"
                      >
                        Open row
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveRecent(scan.id)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-600"
                        aria-label={`Remove ${scan.topic}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div id="saved" className="mt-6">
          {savedVideos.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center">
              <p className="text-sm font-medium text-slate-800">
                No saved videos yet
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Tap Save on any video card to keep it handy for exam revision.
              </p>
            </div>
          ) : (
            <div className="video-row-scroll flex snap-x snap-mandatory gap-4 overflow-x-auto pb-4">
              {savedVideos.map((video) => (
                <article
                  key={video.id}
                  className="flex w-[280px] shrink-0 snap-start flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-all hover:border-slate-300 hover:shadow-md sm:w-[300px]"
                >
                  <button
                    type="button"
                    onClick={() => onPlaySaved(video)}
                    className="relative block aspect-video w-full overflow-hidden bg-slate-900"
                  >
                    {video.thumbnailUrl ? (
                      <img
                        src={video.thumbnailUrl}
                        alt={video.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-slate-800 p-4 text-xs font-medium text-white">
                        {video.source}
                      </div>
                    )}
                    <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-slate-900 shadow">
                        <Play className="h-4 w-4 translate-x-0.5 fill-current" />
                      </span>
                    </div>
                  </button>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500">
                        <span className="truncate">{video.subject}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{video.channel}</span>
                      </div>
                      <h3 className="mt-1 line-clamp-2 text-sm font-semibold text-slate-900">
                        {video.title}
                      </h3>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        onClick={() => onRemoveSaved(video.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                      <a
                        href={video.watchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                      >
                        Open
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
