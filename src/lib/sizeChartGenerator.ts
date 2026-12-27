import { PRINT_RATIOS, type RatioPreset } from './printSpec';

export interface SizeChartOptions {
  shopName: string;
  productTitle: string;
  accentHex?: string;
  includedRatioIds?: string[];
  canvasSize?: number;
}

/**
 * Renders a crisp square (default 2000x2000px) "Included Print Sizes" listing graphic PNG
 * ready to upload directly into an Etsy / Gumroad / Shopify product gallery.
 */
export async function generateSizeChartPng(opts: SizeChartOptions): Promise<Uint8Array> {
  const size = opts.canvasSize || 2000;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const accent = /^#[0-9a-fA-F]{6}$/.test((opts.accentHex || '').trim())
    ? opts.accentHex!.trim()
    : '#0E7490';

  const selectedIds = new Set(
    opts.includedRatioIds && opts.includedRatioIds.length > 0
      ? opts.includedRatioIds
      : PRINT_RATIOS.map((r) => r.id),
  );
  const ratios: RatioPreset[] = PRINT_RATIOS.filter((r) => selectedIds.has(r.id));

  // Background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, size, size);

  // Outer gallery border
  const pad = Math.round(size * 0.045);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = Math.max(2, Math.round(size * 0.002));
  ctx.strokeRect(pad, pad, size - pad * 2, size - pad * 2);

  // Top accent ribbon
  ctx.fillStyle = accent;
  ctx.fillRect(pad, pad, size - pad * 2, Math.round(size * 0.015));

  // Header
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = `700 ${Math.round(size * 0.02)}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(
    `${(opts.shopName || 'INSTANT DIGITAL DOWNLOAD').toUpperCase()}  •  TRUE 300 DPI`,
    size / 2,
    Math.round(size * 0.12),
  );

  ctx.fillStyle = '#0F172A';
  ctx.font = `800 ${Math.round(size * 0.048)}px system-ui, -apple-system, sans-serif`;
  ctx.fillText('INCLUDED PRINT SIZES', size / 2, Math.round(size * 0.185));

  ctx.fillStyle = '#475569';
  ctx.font = `400 ${Math.round(size * 0.023)}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(
    `${ratios.length} High-Resolution Ratio Files — Ready for Home & Pro Printing`,
    size / 2,
    Math.round(size * 0.23),
  );

  // Cards for each ratio
  const startY = Math.round(size * 0.275);
  const availH = Math.round(size * 0.61);
  const gap = Math.round(size * 0.02);
  const cardH = Math.min(
    Math.round(size * 0.115),
    Math.floor((availH - gap * (ratios.length - 1)) / Math.max(1, ratios.length)),
  );
  const cardX = Math.round(size * 0.09);
  const cardW = size - cardX * 2;

  ratios.forEach((ratio, idx) => {
    const y = startY + idx * (cardH + gap);

    // Card surface
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cardX, y, cardW, cardH);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = Math.max(2, Math.round(size * 0.0015));
    ctx.strokeRect(cardX, y, cardW, cardH);

    // Left badge pill
    const badgeW = Math.round(cardW * 0.24);
    ctx.fillStyle = accent;
    ctx.fillRect(cardX, y, badgeW, cardH);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${Math.round(size * 0.026)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(ratio.label, cardX + badgeW / 2, y + Math.round(cardH * 0.48));
    ctx.font = `500 ${Math.round(size * 0.0145)}px system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillText('300 DPI JPG', cardX + badgeW / 2, y + Math.round(cardH * 0.72));

    // Inch & cm text
    const textX = cardX + badgeW + Math.round(size * 0.03);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = `700 ${Math.round(size * 0.021)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(`INCHES:  ${ratio.inchSizes.join('  |  ')}`, textX, y + Math.round(cardH * 0.44));

    ctx.fillStyle = '#475569';
    ctx.font = `500 ${Math.round(size * 0.0175)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(`METRIC:  ${ratio.cmSizes.join('  |  ')}`, textX, y + Math.round(cardH * 0.74));
  });

  // Footer note
  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748B';
  ctx.font = `500 ${Math.round(size * 0.0175)}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(
    'No physical item shipped  •  Instant digital files  •  Print at 100% / Actual Size',
    size / 2,
    Math.round(size * 0.925),
  );

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode size chart PNG.'))),
      'image/png',
    );
  });
  return new Uint8Array(await blob.arrayBuffer());
}
