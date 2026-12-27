/**
 * Standard wall-art print ratio definitions, crop geometry, DPI quality checks,
 * and Etsy/marketplace 20MB / 5-file compliance verification.
 */

export type CropAnchor = 'center' | 'top' | 'bottom';

export interface RatioPreset {
  id: string;
  label: string;
  filenameSlug: string;
  /** Portrait reference width in pixels at 300 DPI */
  portraitWidth: number;
  /** Portrait reference height in pixels at 300 DPI */
  portraitHeight: number;
  /** Printable inch sizes supported by this ratio */
  inchSizes: string[];
  /** Printable cm sizes supported by this ratio */
  cmSizes: string[];
  maxSizeLabel: string;
}

export const PRINT_RATIOS: RatioPreset[] = [
  {
    id: '2x3',
    label: '2:3 Ratio',
    filenameSlug: '2x3_ratio_up_to_24x36in_300dpi',
    portraitWidth: 7200,
    portraitHeight: 10800,
    inchSizes: ['4×6"', '6×9"', '8×12"', '12×18"', '16×24"', '20×30"', '24×36"'],
    cmSizes: ['10×15 cm', '20×30 cm', '40×60 cm', '60×90 cm'],
    maxSizeLabel: 'Up to 24×36 in / 60×90 cm',
  },
  {
    id: '3x4',
    label: '3:4 Ratio',
    filenameSlug: '3x4_ratio_up_to_18x24in_300dpi',
    portraitWidth: 5400,
    portraitHeight: 7200,
    inchSizes: ['6×8"', '9×12"', '12×16"', '15×20"', '18×24"'],
    cmSizes: ['15×20 cm', '30×40 cm', '45×60 cm'],
    maxSizeLabel: 'Up to 18×24 in / 45×60 cm',
  },
  {
    id: '4x5',
    label: '4:5 Ratio',
    filenameSlug: '4x5_ratio_up_to_16x20in_300dpi',
    portraitWidth: 4800,
    portraitHeight: 6000,
    inchSizes: ['4×5"', '8×10"', '12×15"', '16×20"'],
    cmSizes: ['20×25 cm', '30×38 cm', '40×50 cm'],
    maxSizeLabel: 'Up to 16×20 in / 40×50 cm',
  },
  {
    id: '11x14',
    label: '11×14 Inch',
    filenameSlug: '11x14_inch_300dpi',
    portraitWidth: 3300,
    portraitHeight: 4200,
    inchSizes: ['11×14"'],
    cmSizes: ['28×35.5 cm'],
    maxSizeLabel: '11×14 in / 28×35.5 cm',
  },
  {
    id: 'iso',
    label: 'ISO (A1–A5)',
    filenameSlug: 'ISO_A2_A3_A4_A5_300dpi',
    portraitWidth: 4961,
    portraitHeight: 7016,
    inchSizes: ['A5', 'A4', 'A3', 'A2 (5×7" compatible)'],
    cmSizes: ['14.8×21 cm', '21×29.7 cm', '29.7×42 cm', '42×59.4 cm'],
    maxSizeLabel: 'A5, A4, A3, A2 (50×70 cm)',
  },
];

export interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  targetWidth: number;
  targetHeight: number;
}

export type QualityLevel = 'optimal' | 'acceptable' | 'low';

export interface QualityAssessment {
  level: QualityLevel;
  effectiveDpi: number;
  message: string;
}

/**
 * Computes target dimensions preserving source orientation (portrait vs landscape)
 * and calculates the source crop rectangle for the requested anchor.
 */
export function computeCropRect(
  srcWidth: number,
  srcHeight: number,
  preset: RatioPreset,
  anchor: CropAnchor = 'center',
  scaleCap = 1.0,
): CropRect {
  const isLandscape = srcWidth > srcHeight;
  const rawW = isLandscape ? preset.portraitHeight : preset.portraitWidth;
  const rawH = isLandscape ? preset.portraitWidth : preset.portraitHeight;
  const targetWidth = Math.max(1, Math.round(rawW * scaleCap));
  const targetHeight = Math.max(1, Math.round(rawH * scaleCap));

  const targetAspect = targetWidth / targetHeight;
  const srcAspect = srcWidth / srcHeight;

  let sw = srcWidth;
  let sh = srcHeight;
  let sx = 0;
  let sy = 0;

  if (srcAspect > targetAspect) {
    // Source is wider -> crop left/right symmetrically
    sw = Math.round(srcHeight * targetAspect);
    sx = Math.round((srcWidth - sw) / 2);
  } else if (srcAspect < targetAspect) {
    // Source is taller -> crop vertically based on anchor
    sh = Math.round(srcWidth / targetAspect);
    if (anchor === 'top') {
      sy = 0;
    } else if (anchor === 'bottom') {
      sy = srcHeight - sh;
    } else {
      sy = Math.round((srcHeight - sh) / 2);
    }
  }

  return { sx, sy, sw, sh, targetWidth, targetHeight };
}

/**
 * Evaluates effective source DPI when printed at the preset's largest target size.
 */
export function assessSourceQuality(
  srcWidth: number,
  srcHeight: number,
  preset: RatioPreset,
): QualityAssessment {
  const crop = computeCropRect(srcWidth, srcHeight, preset, 'center');
  const ratio = Math.min(crop.sw / crop.targetWidth, crop.sh / crop.targetHeight);
  const effectiveDpi = Math.round(300 * ratio);

  if (effectiveDpi >= 280) {
    return {
      level: 'optimal',
      effectiveDpi: Math.min(300, effectiveDpi),
      message: `Sharp 300 DPI ready (${crop.sw}×${crop.sh}px source crop)`,
    };
  }
  if (effectiveDpi >= 180) {
    return {
      level: 'acceptable',
      effectiveDpi,
      message: `Moderate (~${effectiveDpi} effective DPI at max print size; upscaled to 300 DPI canvas)`,
    };
  }
  return {
    level: 'low',
    effectiveDpi,
    message: `Low source resolution (~${effectiveDpi} effective DPI at max size — best for smaller prints)`,
  };
}

export interface FileLimitEntry {
  name: string;
  sizeBytes: number;
  sizeMb: number;
  within20Mb: boolean;
}

export interface MarketplaceLimitReport {
  files: FileLimitEntry[];
  totalFiles: number;
  withinFiveFileLimit: boolean;
  allUnder20Mb: boolean;
  needsDeliveryPdf: boolean;
  summary: string;
}

export const ETSY_MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB
export const ETSY_MAX_FILES = 5;

/**
 * Evaluates generated output files against common digital marketplace limits (20MB/file, 5 files max).
 */
export function evaluateMarketplaceLimits(
  entries: Array<{ name: string; sizeBytes: number }>,
): MarketplaceLimitReport {
  const files: FileLimitEntry[] = entries.map((e) => ({
    name: e.name,
    sizeBytes: e.sizeBytes,
    sizeMb: Number((e.sizeBytes / (1024 * 1024)).toFixed(2)),
    within20Mb: e.sizeBytes <= ETSY_MAX_FILE_BYTES,
  }));

  const totalFiles = files.length;
  const withinFiveFileLimit = totalFiles <= ETSY_MAX_FILES;
  const allUnder20Mb = files.every((f) => f.within20Mb);
  const needsDeliveryPdf = !withinFiveFileLimit || !allUnder20Mb;

  const summary = !needsDeliveryPdf
    ? `Direct-upload ready: ${totalFiles}/${ETSY_MAX_FILES} files, all under 20 MB.`
    : `Exceeds direct-upload limits (${totalFiles} files or >20 MB) — upload the generated Thank You & Download Link PDF instead!`;

  return {
    files,
    totalFiles,
    withinFiveFileLimit,
    allUnder20Mb,
    needsDeliveryPdf,
    summary,
  };
}
