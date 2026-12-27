import JSZip from 'jszip';
import { evaluateMarketplaceLimits, type MarketplaceLimitReport } from './printSpec';

export interface PackageInputs {
  baseSlug: string;
  ratioFiles: Array<{ filename: string; bytes: Uint8Array }>;
  deliveryPdfBytes?: Uint8Array | null;
  sizeChartPngBytes?: Uint8Array | null;
}

export interface PackageOutput {
  zipBytes: Uint8Array;
  zipFilename: string;
  limitReport: MarketplaceLimitReport;
}

/**
 * Packages all generated assets into a structured ZIP archive and computes
 * Etsy/marketplace 20MB & 5-file compliance status.
 */
export async function buildListingZip(inputs: PackageInputs): Promise<PackageOutput> {
  const safeSlug = inputs.baseSlug.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'printkit';
  const zip = new JSZip();

  const printFolder = zip.folder('print-files');
  const limitTargets: Array<{ name: string; sizeBytes: number }> = [];

  for (const rf of inputs.ratioFiles) {
    printFolder?.file(rf.filename, rf.bytes);
    limitTargets.push({ name: rf.filename, sizeBytes: rf.bytes.byteLength });
  }

  if (inputs.deliveryPdfBytes) {
    const pdfFolder = zip.folder('delivery-pdf');
    pdfFolder?.file(`${safeSlug}_Thank_You_Download_Link.pdf`, inputs.deliveryPdfBytes);
  }

  if (inputs.sizeChartPngBytes) {
    const graphicsFolder = zip.folder('listing-graphics');
    graphicsFolder?.file(`${safeSlug}_Included_Print_Sizes_2000x2000.png`, inputs.sizeChartPngBytes);
  }

  zip.file(
    'README_UPLOAD_GUIDE.txt',
    [
      'PrintKit Studio — Ready-to-List Digital Art Pack',
      '================================================',
      '',
      '1. print-files/: True 300 DPI JPEG files (JFIF APP0 metadata patched).',
      '   - If all files are <= 20 MB and <= 5 files, you may upload them directly.',
      '   - Otherwise, upload print-files/ to Google Drive or Dropbox and share the link.',
      '2. delivery-pdf/: Upload this small (<300 KB) clickable PDF to Etsy / Gumroad',
      '   to bypass the 20 MB per-file limit cleanly.',
      '3. listing-graphics/: Upload the 2000x2000 Included Print Sizes chart into your',
      '   product photo gallery to cut buyer sizing questions.',
    ].join('\n'),
  );

  const zipBytes = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const limitReport = evaluateMarketplaceLimits(limitTargets);

  return {
    zipBytes,
    zipFilename: `${safeSlug}_PrintKit_300DPI_Pack.zip`,
    limitReport,
  };
}
