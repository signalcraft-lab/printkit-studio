import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { patchJpegDpi, readJpegDpi } from '../src/lib/dpiPatcher';
import {
  PRINT_RATIOS,
  assessSourceQuality,
  computeCropRect,
  evaluateMarketplaceLimits,
} from '../src/lib/printSpec';
import { generateDeliveryPdf } from '../src/lib/pdfGenerator';
import { buildListingZip } from '../src/lib/packager';

function makeMinimalJfifJpeg(initialDpi = 72): Uint8Array {
  const hi = (initialDpi >> 8) & 0xff;
  const lo = initialDpi & 0xff;
  return new Uint8Array([
    0xff, 0xd8, // SOI
    0xff, 0xe0, // APP0
    0x00, 0x10, // length 16
    0x4a, 0x46, 0x49, 0x46, 0x00, // "JFIF\0"
    0x01, 0x01, // v1.01
    0x01,       // units = DPI
    hi, lo,     // Xdensity
    hi, lo,     // Ydensity
    0x00, 0x00, // no thumb
    0xff, 0xd9, // EOI
  ]);
}

function makeNoApp0Jpeg(): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8, // SOI
    0xff, 0xe1, 0x00, 0x04, 0x00, 0x00, // dummy APP1
    0xff, 0xd9, // EOI
  ]);
}

describe('JFIF APP0 300 DPI Binary Patcher', () => {
  it('patches an existing 72 DPI JFIF header to true 300 DPI', () => {
    const raw = makeMinimalJfifJpeg(72);
    expect(readJpegDpi(raw)).toEqual({ units: 1, xDensity: 72, yDensity: 72 });

    const patched = patchJpegDpi(raw, 300);
    expect(readJpegDpi(patched)).toEqual({ units: 1, xDensity: 300, yDensity: 300 });
    expect(patched.length).toBe(raw.length);
  });

  it('inserts a JFIF APP0 300 DPI segment when missing', () => {
    const raw = makeNoApp0Jpeg();
    expect(readJpegDpi(raw)).toBeNull();

    const patched = patchJpegDpi(raw, 300);
    expect(readJpegDpi(patched)).toEqual({ units: 1, xDensity: 300, yDensity: 300 });
    expect(patched.length).toBe(raw.length + 18);
  });

  it('rejects non-JPEG bytes', () => {
    expect(() => patchJpegDpi(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), 300)).toThrow();
  });
});

describe('Print Ratio Geometry & Marketplace Limit Checker', () => {
  it('preserves landscape orientation automatically', () => {
    const preset2x3 = PRINT_RATIOS.find((r) => r.id === '2x3')!;
    const rect = computeCropRect(6000, 4000, preset2x3, 'center');
    expect(rect.targetWidth).toBe(10800);
    expect(rect.targetHeight).toBe(7200);
    expect(rect.sx).toBe(0);
    expect(rect.sy).toBe(0);
  });

  it('evaluates source DPI quality tiers accurately', () => {
    const preset11x14 = PRINT_RATIOS.find((r) => r.id === '11x14')!;
    expect(assessSourceQuality(3300, 4200, preset11x14).level).toBe('optimal');
    expect(assessSourceQuality(1000, 1400, preset11x14).level).toBe('low');
  });

  it('flags files exceeding 20MB or 5-file marketplace limits', () => {
    const ok = evaluateMarketplaceLimits([
      { name: 'a.jpg', sizeBytes: 5 * 1024 * 1024 },
      { name: 'b.jpg', sizeBytes: 12 * 1024 * 1024 },
    ]);
    expect(ok.needsDeliveryPdf).toBe(false);

    const over = evaluateMarketplaceLimits([
      { name: 'huge.jpg', sizeBytes: 22 * 1024 * 1024 },
    ]);
    expect(over.allUnder20Mb).toBe(false);
    expect(over.needsDeliveryPdf).toBe(true);
  });
});

describe('Clickable Delivery PDF & Structured ZIP Packager', () => {
  it('generates a valid PDF (<300 KB) containing the clickable URI link', async () => {
    const pdfBytes = await generateDeliveryPdf({
      shopName: 'Northstar Print Studio',
      productTitle: 'Botanical Set of 3',
      downloadUrl: 'https://drive.google.com/drive/folders/test123',
      accentHex: '#0E7490',
      includedRatioIds: ['2x3', '4x5', 'iso'],
    });

    const header = new TextDecoder().decode(pdfBytes.subarray(0, 5));
    expect(header).toBe('%PDF-');
    expect(pdfBytes.byteLength).toBeLessThan(300 * 1024);

    // Reload generated PDF and verify the embedded clickable URI link annotation
    const parsed = await PDFDocument.load(pdfBytes);
    const page = parsed.getPages()[0];
    const annots = page.node.lookup(PDFName.of('Annots'), PDFArray);
    expect(annots.size()).toBe(1);
    const linkDict = annots.lookup(0, PDFDict);
    const action = linkDict.lookup(PDFName.of('A'), PDFDict);
    const uri = action.lookup(PDFName.of('URI'), PDFString);
    expect(uri.decodeText()).toBe('https://drive.google.com/drive/folders/test123');
  });

  it('packages print-files, delivery-pdf, listing-graphics, and README into one ZIP', async () => {
    const jpeg = patchJpegDpi(makeMinimalJfifJpeg(72), 300);
    const pdf = await generateDeliveryPdf({
      shopName: 'Demo Shop',
      productTitle: 'Demo Art',
      downloadUrl: 'https://dropbox.com/sh/demo',
    });

    const pkg = await buildListingZip({
      baseSlug: 'sunset art!',
      ratioFiles: [{ filename: 'sunset_2x3.jpg', bytes: jpeg }],
      deliveryPdfBytes: pdf,
      sizeChartPngBytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
    });

    expect(pkg.zipFilename).toBe('sunset_art_PrintKit_300DPI_Pack.zip');
    const loaded = await JSZip.loadAsync(pkg.zipBytes);
    expect(loaded.file('print-files/sunset_2x3.jpg')).not.toBeNull();
    expect(loaded.file('delivery-pdf/sunset_art_Thank_You_Download_Link.pdf')).not.toBeNull();
    expect(loaded.file('listing-graphics/sunset_art_Included_Print_Sizes_2000x2000.png')).not.toBeNull();
    expect(loaded.file('README_UPLOAD_GUIDE.txt')).not.toBeNull();
  });
});
