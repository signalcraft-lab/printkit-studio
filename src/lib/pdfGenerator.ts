import { PDFDocument, PDFName, PDFString, StandardFonts, rgb } from 'pdf-lib';
import { PRINT_RATIOS, type RatioPreset } from './printSpec';

export interface DeliveryPdfOptions {
  shopName: string;
  productTitle: string;
  downloadUrl: string;
  accentHex?: string;
  thankYouNote?: string;
  includedRatioIds?: string[];
  logoPngBytes?: Uint8Array | null;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return { r: 0.08, g: 0.45, b: 0.56 };
  }
  return {
    r: parseInt(clean.slice(0, 2), 16) / 255,
    g: parseInt(clean.slice(2, 4), 16) / 255,
    b: parseInt(clean.slice(4, 6), 16) / 255,
  };
}

function sanitizeAscii(text: string): string {
  // Standard PDF WinAnsi fonts only support Latin-1 characters cleanly.
  return text
    .replace(/×/g, 'x')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E]/g, '')
    .trim();
}

/**
 * Generates a crisp, <300KB US-Letter "Thank You & Download Link" PDF with a
 * clickable URI link button, copyable fallback URL, and included print-size table.
 */
export async function generateDeliveryPdf(opts: DeliveryPdfOptions): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${sanitizeAscii(opts.productTitle || 'Digital Art Print')} - Download Guide`);
  pdfDoc.setCreator('PrintKit Studio (100% Browser-Local)');

  const page = pdfDoc.addPage([612, 792]); // US Letter
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const accent = hexToRgb(opts.accentHex || '#0E7490');
  const accentColor = rgb(accent.r, accent.g, accent.b);
  const inkDark = rgb(0.1, 0.13, 0.2);
  const inkMuted = rgb(0.38, 0.43, 0.52);
  const bgLight = rgb(0.96, 0.97, 0.99);
  const borderLight = rgb(0.86, 0.89, 0.93);

  const shop = sanitizeAscii(opts.shopName || 'Your Digital Art Studio');
  const title = sanitizeAscii(opts.productTitle || 'Printable Wall Art Collection');
  const safeUrl = (opts.downloadUrl || 'https://drive.google.com/').trim();
  const note = sanitizeAscii(
    opts.thankYouNote ||
      'Thank you for supporting our shop! Your high-resolution 300 DPI print files are hosted securely in the cloud to ensure lossless quality without marketplace file-size limits.',
  );

  // Top accent bar
  page.drawRectangle({ x: 0, y: 774, width: 612, height: 18, color: accentColor });

  let cursorY = 735;

  // Optional logo
  if (opts.logoPngBytes && opts.logoPngBytes.length > 0) {
    try {
      const logoImg = await pdfDoc.embedPng(opts.logoPngBytes);
      const dims = logoImg.scaleToFit(120, 44);
      page.drawImage(logoImg, {
        x: (612 - dims.width) / 2,
        y: cursorY - dims.height + 12,
        width: dims.width,
        height: dims.height,
      });
      cursorY -= dims.height + 14;
    } catch {
      // Ignore invalid logo bytes gracefully
    }
  }

  // Shop name eyebrow
  const shopUpper = shop.toUpperCase();
  const shopWidth = fontBold.widthOfTextAtSize(shopUpper, 10);
  page.drawText(shopUpper, {
    x: (612 - shopWidth) / 2,
    y: cursorY,
    size: 10,
    font: fontBold,
    color: accentColor,
  });

  cursorY -= 34;
  const heading = 'Thank You for Your Order!';
  const headingWidth = fontBold.widthOfTextAtSize(heading, 24);
  page.drawText(heading, {
    x: (612 - headingWidth) / 2,
    y: cursorY,
    size: 24,
    font: fontBold,
    color: inkDark,
  });

  cursorY -= 24;
  const titleWidth = fontRegular.widthOfTextAtSize(title, 13);
  page.drawText(title, {
    x: Math.max(48, (612 - titleWidth) / 2),
    y: cursorY,
    size: 13,
    font: fontRegular,
    color: inkMuted,
  });

  // Thank-you note card
  cursorY -= 86;
  page.drawRectangle({
    x: 48,
    y: cursorY,
    width: 516,
    height: 66,
    color: bgLight,
    borderColor: borderLight,
    borderWidth: 1,
  });

  // Simple line wrap for note
  const words = note.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (fontRegular.widthOfTextAtSize(candidate, 10.5) > 480) {
      if (current) lines.push(current);
      current = w;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);

  lines.slice(0, 3).forEach((line, idx) => {
    page.drawText(line, {
      x: 66,
      y: cursorY + 44 - idx * 15,
      size: 10.5,
      font: fontRegular,
      color: inkDark,
    });
  });

  // Clickable Download Button
  cursorY -= 68;
  const btnWidth = 280;
  const btnHeight = 46;
  const btnX = (612 - btnWidth) / 2;
  const btnY = cursorY;

  page.drawRectangle({
    x: btnX,
    y: btnY,
    width: btnWidth,
    height: btnHeight,
    color: accentColor,
  });

  const btnText = 'CLICK HERE TO DOWNLOAD YOUR FILES';
  const btnTextWidth = fontBold.widthOfTextAtSize(btnText, 11);
  page.drawText(btnText, {
    x: btnX + (btnWidth - btnTextWidth) / 2,
    y: btnY + 18,
    size: 11,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  // Embed real clickable PDF URI link annotation on the button
  const linkAnnot = pdfDoc.context.register(
    pdfDoc.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [btnX, btnY, btnX + btnWidth, btnY + btnHeight],
      Border: [0, 0, 0],
      A: {
        Type: 'Action',
        S: 'URI',
        URI: PDFString.of(safeUrl),
      },
    }),
  );
  page.node.set(PDFName.of('Annots'), pdfDoc.context.obj([linkAnnot]));

  // Backup raw URL text
  cursorY -= 24;
  const backupLabel = `Direct link (if button does not open): ${sanitizeAscii(safeUrl).slice(0, 72)}`;
  const backupWidth = fontRegular.widthOfTextAtSize(backupLabel, 8.5);
  page.drawText(backupLabel, {
    x: Math.max(48, (612 - backupWidth) / 2),
    y: cursorY,
    size: 8.5,
    font: fontRegular,
    color: inkMuted,
  });

  // Included Print Sizes Table
  cursorY -= 42;
  page.drawText('INCLUDED 300 DPI PRINT SIZES', {
    x: 48,
    y: cursorY,
    size: 11,
    font: fontBold,
    color: inkDark,
  });

  const selectedIds = new Set(
    opts.includedRatioIds && opts.includedRatioIds.length > 0
      ? opts.includedRatioIds
      : PRINT_RATIOS.map((r) => r.id),
  );
  const included: RatioPreset[] = PRINT_RATIOS.filter((r) => selectedIds.has(r.id));

  cursorY -= 16;
  page.drawLine({
    start: { x: 48, y: cursorY },
    end: { x: 564, y: cursorY },
    thickness: 1,
    color: borderLight,
  });

  included.forEach((ratio) => {
    cursorY -= 24;
    page.drawText(sanitizeAscii(ratio.label), {
      x: 54,
      y: cursorY,
      size: 10,
      font: fontBold,
      color: accentColor,
    });
    page.drawText(sanitizeAscii(ratio.inchSizes.join(', ')), {
      x: 155,
      y: cursorY,
      size: 9.5,
      font: fontRegular,
      color: inkDark,
    });
    page.drawText(sanitizeAscii(ratio.cmSizes.join(', ')), {
      x: 385,
      y: cursorY,
      size: 9,
      font: fontRegular,
      color: inkMuted,
    });
    page.drawLine({
      start: { x: 48, y: cursorY - 8 },
      end: { x: 564, y: cursorY - 8 },
      thickness: 0.5,
      color: borderLight,
    });
  });

  // Quick Printing Tips
  cursorY -= 38;
  page.drawText('QUICK PRINTING TIPS FOR BEST RESULTS', {
    x: 48,
    y: cursorY,
    size: 11,
    font: fontBold,
    color: inkDark,
  });

  const tips = [
    '1. Download and unzip the files on a desktop/laptop (or Files app on mobile) before printing.',
    '2. Choose the ratio file matching your frame size so the artwork prints with zero awkward cropping.',
    '3. For gallery-grade results, print on heavy matte paper (200-300 gsm) at "Actual Size / 100%".',
    '4. Colors may vary slightly across screens and printers due to monitor calibration differences.',
  ];
  tips.forEach((tip, idx) => {
    page.drawText(tip, {
      x: 54,
      y: cursorY - 20 - idx * 16,
      size: 9.5,
      font: fontRegular,
      color: inkDark,
    });
  });

  // Footer
  page.drawText(`Personal use only. (c) ${shop}`, {
    x: 48,
    y: 34,
    size: 8.5,
    font: fontRegular,
    color: inkMuted,
  });

  return pdfDoc.save();
}
