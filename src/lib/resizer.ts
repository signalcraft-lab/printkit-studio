import { patchJpegDpi } from './dpiPatcher';
import { computeCropRect, type CropAnchor, type RatioPreset } from './printSpec';

export interface RenderedRatioFile {
  preset: RatioPreset;
  filename: string;
  bytes: Uint8Array;
  width: number;
  height: number;
}

/**
 * Step-down canvas drawing prevents aliasing / jagged lines when downscaling large artwork.
 */
function drawResampled(
  source: HTMLImageElement | HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  targetW: number,
  targetH: number,
): HTMLCanvasElement {
  let curCanvas = document.createElement('canvas');
  curCanvas.width = sw;
  curCanvas.height = sh;
  const curCtx = curCanvas.getContext('2d');
  if (!curCtx) throw new Error('Canvas 2D context unavailable.');
  curCtx.imageSmoothingEnabled = true;
  curCtx.imageSmoothingQuality = 'high';
  curCtx.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh);

  // Halve step-by-step while more than 2x larger than target
  while (curCanvas.width * 0.5 > targetW && curCanvas.height * 0.5 > targetH) {
    const nextW = Math.max(targetW, Math.round(curCanvas.width * 0.5));
    const nextH = Math.max(targetH, Math.round(curCanvas.height * 0.5));
    const nextCanvas = document.createElement('canvas');
    nextCanvas.width = nextW;
    nextCanvas.height = nextH;
    const nextCtx = nextCanvas.getContext('2d');
    if (!nextCtx) throw new Error('Canvas 2D context unavailable.');
    nextCtx.imageSmoothingEnabled = true;
    nextCtx.imageSmoothingQuality = 'high';
    nextCtx.drawImage(curCanvas, 0, 0, nextW, nextH);
    curCanvas = nextCanvas;
  }

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = targetW;
  finalCanvas.height = targetH;
  const finalCtx = finalCanvas.getContext('2d');
  if (!finalCtx) throw new Error('Canvas 2D context unavailable.');
  finalCtx.fillStyle = '#FFFFFF';
  finalCtx.fillRect(0, 0, targetW, targetH);
  finalCtx.imageSmoothingEnabled = true;
  finalCtx.imageSmoothingQuality = 'high';
  finalCtx.drawImage(curCanvas, 0, 0, targetW, targetH);
  return finalCanvas;
}

async function canvasToJpegBytes(canvas: HTMLCanvasElement, quality = 0.92): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode JPEG from canvas.'))),
      'image/jpeg',
      quality,
    );
  });
  const buf = await blob.arrayBuffer();
  return new Uint8Array(buf);
}

/**
 * Renders one ratio preset from an HTMLImageElement into a true 300 DPI JPEG Uint8Array.
 */
export async function renderRatioJpeg(
  img: HTMLImageElement,
  preset: RatioPreset,
  baseSlug: string,
  anchor: CropAnchor = 'center',
  quality = 0.92,
  scaleCap = 1.0,
): Promise<RenderedRatioFile> {
  const rect = computeCropRect(img.naturalWidth, img.naturalHeight, preset, anchor, scaleCap);
  const canvas = drawResampled(
    img,
    rect.sx,
    rect.sy,
    rect.sw,
    rect.sh,
    rect.targetWidth,
    rect.targetHeight,
  );
  const rawJpeg = await canvasToJpegBytes(canvas, quality);
  const patched300Dpi = patchJpegDpi(rawJpeg, 300);
  const safeSlug = baseSlug.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'artwork';
  return {
    preset,
    filename: `${safeSlug}_${preset.filenameSlug}.jpg`,
    bytes: patched300Dpi,
    width: rect.targetWidth,
    height: rect.targetHeight,
  };
}
