/**
 * Removes hidden metadata from uploaded photos before they are stored.
 *
 * Phone photos usually carry EXIF data, often including the GPS position where
 * they were taken (for a breeder, their loft) and the device. Published bird
 * photos are public, so that data must not survive the upload.
 *
 * What stays: the pixels, the colour profile, and the photo's rotation (kept
 * as a minimal EXIF block with nothing else in it, so phone photos don't turn
 * sideways). Anything that can't be parsed cleanly is rejected, not stored.
 */
export class ImageMetadataError extends Error {}

export function stripImageMetadata(data: Buffer, mime: string): Buffer {
  if (mime === 'image/jpeg') return stripJpeg(data);
  if (mime === 'image/png') return stripPng(data);
  if (mime === 'image/webp') return stripWebp(data);
  throw new ImageMetadataError('Unsupported image type.');
}

// ---------------------------------------------------------------- JPEG

/** Orientation (1–8) from an EXIF APP1 payload, or null. */
function exifOrientation(app1: Buffer): number | null {
  // "Exif\0\0" then a TIFF header.
  if (app1.length < 14 || app1.toString('latin1', 0, 6) !== 'Exif\0\0') return null;
  const tiff = app1.subarray(6);
  const order = tiff.toString('latin1', 0, 2);
  if (order !== 'II' && order !== 'MM') return null;
  const le = order === 'II';
  const u16 = (o: number) => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
  const u32 = (o: number) => (le ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o));
  if (tiff.length < 8 || u16(2) !== 42) return null;
  const ifd = u32(4);
  if (ifd + 2 > tiff.length) return null;
  const count = u16(ifd);
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > tiff.length) return null;
    if (u16(entry) === 0x0112) {
      const value = u16(entry + 8);
      return value >= 1 && value <= 8 ? value : null;
    }
  }
  return null;
}

/** A minimal EXIF APP1 segment holding only the orientation. */
function orientationSegment(orientation: number) {
  const tiff = Buffer.alloc(26);
  tiff.write('II', 0, 'latin1'); // little-endian
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(8, 4); // first IFD right after the header
  tiff.writeUInt16LE(1, 8); // one entry
  tiff.writeUInt16LE(0x0112, 10); // Orientation
  tiff.writeUInt16LE(3, 12); // SHORT
  tiff.writeUInt32LE(1, 14); // count
  tiff.writeUInt16LE(orientation, 18); // value (padded to 4 bytes)
  tiff.writeUInt32LE(0, 22); // no next IFD
  const payload = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const header = Buffer.alloc(4);
  header.writeUInt16BE(0xffe1, 0);
  header.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([header, payload]);
}

function stripJpeg(data: Buffer): Buffer {
  if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8)
    throw new ImageMetadataError('Not a JPEG file.');
  const kept: Buffer[] = [data.subarray(0, 2)];
  let orientation: number | null = null;
  let pos = 2;
  while (pos < data.length) {
    if (data[pos] !== 0xff) throw new ImageMetadataError('Malformed JPEG.');
    // Fill bytes (0xFF padding) may precede a marker.
    while (pos < data.length && data[pos] === 0xff && data[pos + 1] === 0xff) pos++;
    const marker = data[pos + 1];
    if (marker === undefined) throw new ImageMetadataError('Truncated JPEG.');
    // Markers without a length.
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      kept.push(data.subarray(pos, pos + 2));
      pos += 2;
      continue;
    }
    if (marker === 0xd9) {
      kept.push(data.subarray(pos, pos + 2));
      pos += 2;
      break;
    }
    if (pos + 4 > data.length) throw new ImageMetadataError('Truncated JPEG.');
    const length = data.readUInt16BE(pos + 2);
    if (length < 2 || pos + 2 + length > data.length)
      throw new ImageMetadataError('Malformed JPEG segment.');
    const segment = data.subarray(pos, pos + 2 + length);
    const payload = segment.subarray(4);
    if (marker === 0xda) {
      // Start of scan: keep its header, then the compressed data up to the next
      // real marker (0xFF followed by something other than 0x00, a restart
      // marker or more fill). Progressive JPEGs have several scans, so parsing
      // continues from there; anything after the end-of-image marker is dropped.
      kept.push(segment);
      let i = pos + 2 + length;
      while (i < data.length - 1) {
        if (data[i] === 0xff) {
          const next = data[i + 1];
          if (next !== 0x00 && next !== 0xff && !(next >= 0xd0 && next <= 0xd7)) break;
        }
        i++;
      }
      if (i >= data.length - 1) {
        // No end marker: keep the data and close the image properly.
        kept.push(data.subarray(pos + 2 + length), Buffer.from([0xff, 0xd9]));
        pos = data.length;
        break;
      }
      kept.push(data.subarray(pos + 2 + length, i));
      pos = i;
      continue;
    }
    const isApp = marker >= 0xe0 && marker <= 0xef;
    // JPEG extension markers (0xF0–0xFD) carry no image data a viewer needs, but can hide data.
    const isExtension = marker >= 0xf0 && marker <= 0xfd;
    const keep =
      !isApp && !isExtension && marker !== 0xfe // tables, frame headers… (not comments)
        ? true
        : marker === 0xe0 // JFIF
          ? true
          : marker === 0xe2 // colour profile only
            ? payload.toString('latin1', 0, 12) === 'ICC_PROFILE\0'
            : marker === 0xee; // Adobe colour transform
    if (marker === 0xe1 && orientation === null) orientation = exifOrientation(payload);
    if (keep) kept.push(segment);
    pos += 2 + length;
  }
  if (orientation && orientation !== 1) {
    // After the JFIF header if there is one, otherwise straight after the start marker.
    const afterJfif = kept[1] && kept[1][0] === 0xff && kept[1][1] === 0xe0 ? 2 : 1;
    kept.splice(afterJfif, 0, orientationSegment(orientation));
  }
  return Buffer.concat(kept);
}

// ---------------------------------------------------------------- PNG

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
/**
 * Chunks needed to show the picture: header, palette, pixels, transparency,
 * colour information and animation frames. Everything else (EXIF, text,
 * timestamps, and private chunks a program may have added) is dropped.
 */
const PNG_KEEP = new Set([
  'IHDR',
  'PLTE',
  'IDAT',
  'IEND',
  'tRNS',
  'cHRM',
  'gAMA',
  'iCCP',
  'sBIT',
  'sRGB',
  'cICP',
  'mDCV',
  'cLLI',
  'bKGD',
  'pHYs',
  'acTL',
  'fcTL',
  'fdAT',
]);

function stripPng(data: Buffer): Buffer {
  if (!data.subarray(0, 8).equals(PNG_SIGNATURE)) throw new ImageMetadataError('Not a PNG file.');
  const kept: Buffer[] = [PNG_SIGNATURE];
  let pos = 8;
  let ended = false;
  while (pos < data.length) {
    if (pos + 12 > data.length) throw new ImageMetadataError('Truncated PNG.');
    const length = data.readUInt32BE(pos);
    const type = data.toString('latin1', pos + 4, pos + 8);
    const end = pos + 12 + length;
    if (end > data.length) throw new ImageMetadataError('Malformed PNG chunk.');
    if (PNG_KEEP.has(type)) kept.push(data.subarray(pos, end));
    pos = end;
    if (type === 'IEND') {
      ended = true;
      break;
    }
  }
  if (!ended) throw new ImageMetadataError('Truncated PNG.');
  return Buffer.concat(kept);
}

// ---------------------------------------------------------------- WebP

const WEBP_KEEP = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF', 'ICCP']);

function stripWebp(data: Buffer): Buffer {
  if (
    data.length < 12 ||
    data.toString('latin1', 0, 4) !== 'RIFF' ||
    data.toString('latin1', 8, 12) !== 'WEBP'
  )
    throw new ImageMetadataError('Not a WebP file.');
  const kept: Buffer[] = [];
  let pos = 12;
  while (pos < data.length) {
    if (pos + 8 > data.length) throw new ImageMetadataError('Truncated WebP.');
    const type = data.toString('latin1', pos, pos + 4);
    const size = data.readUInt32LE(pos + 4);
    const end = pos + 8 + size + (size % 2); // chunks are padded to an even length
    if (pos + 8 + size > data.length) throw new ImageMetadataError('Malformed WebP chunk.');
    // Only the chunks needed to show the picture; EXIF, XMP and anything unknown is dropped.
    if (WEBP_KEEP.has(type)) {
      const chunk = Buffer.from(data.subarray(pos, Math.min(end, data.length)));
      // The extended header flags which optional chunks exist; clear EXIF (0x08) and XMP (0x04).
      if (type === 'VP8X' && size >= 1) chunk[8] &= ~(0x08 | 0x04);
      kept.push(chunk);
    }
    pos = end;
  }
  const body = Buffer.concat(kept);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'latin1');
  header.writeUInt32LE(body.length + 4, 4);
  header.write('WEBP', 8, 'latin1');
  return Buffer.concat([header, body]);
}
