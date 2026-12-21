import { ExternalLink, CheckCircle2 } from "lucide-react";
import type { StudyAnalysisResult } from "../types";

interface QuestionBreakdownProps {
  result: StudyAnalysisResult;
}

export function QuestionBreakdown({ result }: QuestionBreakdownProps) {
  const typeLabel =
    result.detectedType === "answer"
      ? "Worked answer check"
      : result.detectedType === "concept"
        ? "Concept note"
        : "Question detected";

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span>{typeLabel}</span>
          <span aria-hidden="true">·</span>
          <span>{result.subject}</span>
          <span aria-hidden="true">·</span>
          <span>{result.level}</span>
        </div>

        <h3 className="mt-2 text-lg font-semibold text-slate-900">
          What we read from your photo
        </h3>

        <div className="mt-3 rounded-xl bg-slate-50 px-4 py-3.5 font-mono text-sm leading-relaxed text-slate-900">
          {result.transcription}
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          {result.summary}
        </p>

        {result.answerFeedback && (
          <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/70 p-4">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              <div>
                <p className="text-xs font-semibold text-blue-900">
                  Feedback on your answer
                </p>
                <p className="mt-1 text-sm leading-relaxed text-blue-900/90">
                  {result.answerFeedback}
                </p>
              </div>
            </div>
          </div>
        )}

        {result.youtubeSearchLinks.length > 0 && (
          <div className="mt-6 border-t border-slate-100 pt-5">
            <p className="text-xs font-medium text-slate-500">
              Search more on YouTube
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {result.youtubeSearchLinks.map((link) => (
                <a
                  key={link.url}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                >
                  <span className="max-w-[240px] truncate">{link.label}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5">
        <h3 className="text-lg font-semibold text-slate-900">
          Quick steps to follow
        </h3>
        <p className="mt-1 text-sm text-slate-500">
          Keep these handy while watching the row above.
        </p>

        <ol className="mt-5 space-y-4">
          {result.steps.map((step, idx) => (
            <li key={`${idx}-${step.slice(0, 16)}`} className="flex gap-3.5">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 font-mono text-xs font-medium text-slate-700 tabular-nums">
                {idx + 1}
              </span>
              <p className="text-sm leading-relaxed text-slate-700">{step}</p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
