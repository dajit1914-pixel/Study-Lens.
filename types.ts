export type DetectedType = "question" | "answer" | "concept";

export interface VideoResult {
  id: string;
  videoId?: string;
  title: string;
  channel: string;
  source: string;
  watchUrl: string;
  embedUrl?: string;
  thumbnailUrl?: string;
  kind: "direct" | "concept";
  embeddable: boolean;
}

export interface SearchQueryLink {
  label: string;
  query: string;
  url: string;
}

export interface StudyAnalysisResult {
  id: string;
  createdAt: number;
  detectedType: DetectedType;
  transcription: string;
  subject: string;
  level: string;
  topic: string;
  summary: string;
  answerFeedback: string;
  steps: string[];
  videos: VideoResult[];
  youtubeSearchLinks: SearchQueryLink[];
  previewThumbnail?: string;
}

export interface FindVideosRequest {
  imageBase64?: string;
  mimeType?: string;
  questionText?: string;
  note?: string;
}

export interface SavedVideo extends VideoResult {
  savedAt: number;
  topic: string;
  subject: string;
}

export interface RecentScan {
  id: string;
  createdAt: number;
  topic: string;
  subject: string;
  transcription: string;
  videoCount: number;
  previewThumbnail?: string;
  result: StudyAnalysisResult;
}
