/**
 * JFIF APP0 300 DPI Binary Header Patcher
 * HTML5 Canvas exports JPEG files with default 72/96 DPI metadata (or omits DPI).
 * This patches (or inserts) the JFIF APP0 segment directly in browser memory so
 * Photoshop, Windows Properties, macOS Preview, and print shops read true 300 DPI.
 */

export interface DpiInfo {
  units: number;
  xDensity: number;
  yDensity: number;
}

const JFIF_SIGNATURE = [0x4a, 0x46, 0x49, 0x46, 0x00]; // "JFIF\0"

function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8;
}

function findJfifApp0Offset(bytes: Uint8Array): number {
  let offset = 2; // skip SOI (FF D8)
  while (offset + 4 < bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1];
    // Start of Scan or EOI -> stop scanning markers
    if (marker === 0xda || marker === 0xd9) break;
    const segLen = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (marker === 0xe0 && segLen >= 16) {
      let match = true;
      for (let i = 0; i < JFIF_SIGNATURE.length; i++) {
        if (bytes[offset + 4 + i] !== JFIF_SIGNATURE[i]) {
          match = false;
          break;
        }
      }
      if (match) return offset;
    }
    offset += 2 + segLen;
  }
  return -1;
}

/**
 * Patches a JPEG Uint8Array in-memory to declare exact DPI (default 300 DPI).
 * Returns a new Uint8Array with a valid JFIF APP0 segment.
 */
export function patchJpegDpi(jpegBytes: Uint8Array, dpi = 300): Uint8Array {
  if (!isJpeg(jpegBytes)) {
    throw new Error('Input is not a valid JPEG (missing FF D8 SOI header).');
  }
  if (!Number.isInteger(dpi) || dpi < 1 || dpi > 65535) {
    throw new Error(`Invalid DPI value: ${dpi}`);
  }

  const app0Offset = findJfifApp0Offset(jpegBytes);
  const hi = (dpi >> 8) & 0xff;
  const lo = dpi & 0xff;

  if (app0Offset !== -1) {
    const out = new Uint8Array(jpegBytes);
    // JFIF layout from app0Offset:
    // +0..1: FF E0 | +2..3: length | +4..8: "JFIF\0" | +9..10: version | +11: units (1=DPI) | +12..13: Xdensity | +14..15: Ydensity
    out[app0Offset + 11] = 1; // 1 = dots per inch
    out[app0Offset + 12] = hi;
    out[app0Offset + 13] = lo;
    out[app0Offset + 14] = hi;
    out[app0Offset + 15] = lo;
    return out;
  }

  // No JFIF APP0 segment present -> insert a standard 18-byte APP0 segment right after SOI
  const app0 = new Uint8Array([
    0xff, 0xe0, // APP0 marker
    0x00, 0x10, // segment length = 16 bytes
    0x4a, 0x46, 0x49, 0x46, 0x00, // "JFIF\0"
    0x01, 0x01, // JFIF v1.01
    0x01,       // units = 1 (dots per inch)
    hi, lo,     // Xdensity
    hi, lo,     // Ydensity
    0x00, 0x00, // no thumbnail
  ]);

  const out = new Uint8Array(jpegBytes.length + app0.length);
  out.set(jpegBytes.subarray(0, 2), 0);
  out.set(app0, 2);
  out.set(jpegBytes.subarray(2), 2 + app0.length);
  return out;
}

/**
 * Reads DPI metadata from a JPEG Uint8Array's JFIF APP0 segment.
 */
export function readJpegDpi(jpegBytes: Uint8Array): DpiInfo | null {
  if (!isJpeg(jpegBytes)) return null;
  const app0Offset = findJfifApp0Offset(jpegBytes);
  if (app0Offset === -1) return null;
  return {
    units: jpegBytes[app0Offset + 11],
    xDensity: (jpegBytes[app0Offset + 12] << 8) | jpegBytes[app0Offset + 13],
    yDensity: (jpegBytes[app0Offset + 14] << 8) | jpegBytes[app0Offset + 15],
  };
}
