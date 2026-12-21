export interface ProcessedImage {
  dataUrl: string;
  base64: string;
  mimeType: string;
  thumbnailDataUrl: string;
  width: number;
  height: number;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load that image. Please try another file."));
    img.src = src;
  });
}

function renderToDataUrl(
  img: HTMLImageElement,
  maxDimension: number,
  quality: number,
  rotationDeg = 0
): { dataUrl: string; width: number; height: number } {
  const radians = (rotationDeg * Math.PI) / 180;
  const swap = Math.abs(rotationDeg % 180) === 90;
  const srcW = swap ? img.naturalHeight : img.naturalWidth;
  const srcH = swap ? img.naturalWidth : img.naturalHeight;

  const scale = Math.min(1, maxDimension / Math.max(srcW, srcH, 1));
  const outW = Math.max(1, Math.round(srcW * scale));
  const outH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Your browser could not process the photo.");
  }

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, outW, outH);
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate(radians);

  const drawW = swap ? outH : outW;
  const drawH = swap ? outW : outH;
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

  return {
    dataUrl: canvas.toDataURL("image/jpeg", quality),
    width: outW,
    height: outH,
  };
}

export async function processImageSource(
  src: string,
  rotationDeg = 0
): Promise<ProcessedImage> {
  const img = await loadImage(src);
  const full = renderToDataUrl(img, 1280, 0.86, rotationDeg);
  const thumb = renderToDataUrl(img, 320, 0.72, rotationDeg);
  const base64 = full.dataUrl.split(",")[1] || "";

  return {
    dataUrl: full.dataUrl,
    base64,
    mimeType: "image/jpeg",
    thumbnailDataUrl: thumb.dataUrl,
    width: full.width,
    height: full.height,
  };
}

export async function fileToProcessedImage(file: File): Promise<ProcessedImage> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select an image file (JPG, PNG, or WebP).");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    return await processImageSource(objectUrl, 0);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function urlToProcessedImage(url: string): Promise<ProcessedImage> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error("Could not load the sample photo.");
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    return await processImageSource(objectUrl, 0);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function rotateProcessedImage(
  currentDataUrl: string,
  deltaDegrees = 90
): Promise<ProcessedImage> {
  return processImageSource(currentDataUrl, deltaDegrees);
}
