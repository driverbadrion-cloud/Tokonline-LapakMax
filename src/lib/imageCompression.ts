export interface CompressionResult {
  dataUrl: string;
  originalSize: number;
  compressedSize: number;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  elapsedMs: number;
  savingsPercent: number;
  method: 'fast' | 'legacy';
}

export interface CompressionOptions {
  maxWidth: number;
  maxHeight: number;
  quality: number;
  maxBytes?: number;
}

export const COMPRESSION_PRESETS = {
  product: { maxWidth: 500, maxHeight: 500, quality: 0.68, maxBytes: 85000 },
  productEco: { maxWidth: 360, maxHeight: 360, quality: 0.6, maxBytes: 40000 },
  proof: { maxWidth: 800, maxHeight: 800, quality: 0.68, maxBytes: 150000 },
  banner: { maxWidth: 1200, maxHeight: 600, quality: 0.72, maxBytes: 180000 },
  logo: { maxWidth: 300, maxHeight: 300, quality: 0.72, maxBytes: 60000 },
  qris: { maxWidth: 700, maxHeight: 700, quality: 0.75, maxBytes: 140000 },
} as const;

let cachedWebpSupport: boolean | null = null;
function supportsWebpEncode(canvas: HTMLCanvasElement): boolean {
  if (cachedWebpSupport !== null) return cachedWebpSupport;
  try {
    cachedWebpSupport = canvas.toDataURL('image/webp', 0.5).startsWith('data:image/webp');
  } catch {
    cachedWebpSupport = false;
  }
  return cachedWebpSupport;
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return Math.floor((base64.length * 3) / 4);
}

function fitDimensions(
  srcW: number,
  srcH: number,
  maxW: number,
  maxH: number
): { w: number; h: number } {
  let w = srcW;
  let h = srcH;
  if (w > maxW) {
    h = Math.round((h * maxW) / w);
    w = maxW;
  }
  if (h > maxH) {
    w = Math.round((w * maxH) / h);
    h = maxH;
  }
  return { w: Math.max(1, w), h: Math.max(1, h) };
}

/**
 * Fast modern browser compression using createImageBitmap + direct Canvas resize
 * with progressive quality adjustment so output always stays compact for Firestore.
 */
export async function compressImageFast(
  file: File,
  options: CompressionOptions
): Promise<CompressionResult> {
  const t0 = performance.now();
  const originalSize = file.size;

  const bitmap = await createImageBitmap(file);
  const originalWidth = bitmap.width;
  const originalHeight = bitmap.height;
  const { w, h } = fitDimensions(originalWidth, originalHeight, options.maxWidth, options.maxHeight);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('Canvas tidak didukung oleh browser.');
  }

  // White background for transparent PNGs converted to JPEG
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  const outputMime = supportsWebpEncode(canvas) ? 'image/webp' : 'image/jpeg';
  let quality = options.quality;
  let dataUrl = canvas.toDataURL(outputMime, quality);
  let compressedSize = estimateDataUrlBytes(dataUrl);

  // Progressively lower quality if exceeding target Firestore-safe byte limit
  const maxBytes = options.maxBytes ?? 85000;
  let attempts = 0;
  while (compressedSize > maxBytes && quality > 0.32 && attempts < 6) {
    quality = Math.max(0.32, quality - 0.08);
    dataUrl = canvas.toDataURL(outputMime, quality);
    compressedSize = estimateDataUrlBytes(dataUrl);
    attempts += 1;
  }

  const elapsedMs = Math.max(0.1, performance.now() - t0);
  const savingsPercent =
    originalSize > 0 ? Math.max(0, Math.round((1 - compressedSize / originalSize) * 100)) : 0;

  return {
    dataUrl,
    originalSize,
    compressedSize,
    width: w,
    height: h,
    originalWidth,
    originalHeight,
    elapsedMs,
    savingsPercent,
    method: 'fast',
  };
}

/**
 * Legacy compression method (FileReader -> DataURL -> HTMLImageElement -> step canvas)
 * Used in Speed benchmark tab to compare real browser processing time vs fast method.
 */
export async function compressImageLegacy(
  file: File,
  options: CompressionOptions
): Promise<CompressionResult> {
  const t0 = performance.now();
  const originalSize = file.size;

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Gagal memuat gambar.'));
    image.src = rawDataUrl;
  });

  const originalWidth = img.naturalWidth;
  const originalHeight = img.naturalHeight;
  const { w, h } = fitDimensions(originalWidth, originalHeight, options.maxWidth, options.maxHeight);

  // Full-resolution intermediate canvas (how legacy compressors work)
  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = originalWidth;
  fullCanvas.height = originalHeight;
  const fullCtx = fullCanvas.getContext('2d');
  if (!fullCtx) throw new Error('Canvas tidak didukung.');
  fullCtx.fillStyle = '#ffffff';
  fullCtx.fillRect(0, 0, originalWidth, originalHeight);
  fullCtx.drawImage(img, 0, 0);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) throw new Error('Canvas tidak didukung.');
  outCtx.fillStyle = '#ffffff';
  outCtx.fillRect(0, 0, w, h);
  outCtx.drawImage(fullCanvas, 0, 0, w, h);

  const dataUrl = outCanvas.toDataURL('image/jpeg', options.quality);
  const compressedSize = estimateDataUrlBytes(dataUrl);
  const elapsedMs = Math.max(0.1, performance.now() - t0);
  const savingsPercent =
    originalSize > 0 ? Math.max(0, Math.round((1 - compressedSize / originalSize) * 100)) : 0;

  return {
    dataUrl,
    originalSize,
    compressedSize,
    width: w,
    height: h,
    originalWidth,
    originalHeight,
    elapsedMs,
    savingsPercent,
    method: 'legacy',
  };
}
