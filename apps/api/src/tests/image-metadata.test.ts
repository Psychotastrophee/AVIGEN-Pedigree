import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ImageMetadataError, stripImageMetadata } from '../lib/imageMetadata.js';

// Small images made with Pillow that carry fake GPS coordinates (Ghent), a camera
// make, comments/XMP, an orientation of 6, and (progressive) junk after the image.
const fixture = (name: string) =>
  readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)));
const LEAKS = ['GPS', 'FakeCam', 'secret', 'xmpmeta', 'MOTION', 'Comment'];
const leaks = (b: Buffer) => LEAKS.filter((w) => b.includes(Buffer.from(w, 'latin1')));

/** The entries (tag → first value) of a JPEG's main EXIF directory, or null without EXIF. */
function jpegExif(b: Buffer) {
  const at = b.indexOf(Buffer.from('Exif\0\0', 'latin1'));
  if (at < 0) return null;
  const tiff = b.subarray(at + 6);
  const le = tiff.toString('latin1', 0, 2) === 'II';
  const u16 = (o: number) => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
  const ifd = le ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4);
  const tags = new Map<number, number>();
  for (let i = 0; i < u16(ifd); i++) tags.set(u16(ifd + 2 + i * 12), u16(ifd + 2 + i * 12 + 8));
  return tags;
}
const GPS_TAG = 0x8825;
const MAKE_TAG = 0x010f;
const ORIENTATION_TAG = 0x0112;

describe('photo metadata removal', () => {
  it('the fixtures really contain metadata', () => {
    for (const name of ['photo-exif.jpg', 'photo-progressive.jpg']) {
      const tags = jpegExif(fixture(name))!;
      expect(tags.has(GPS_TAG)).toBe(true);
      expect(tags.has(MAKE_TAG)).toBe(true);
      expect(tags.get(ORIENTATION_TAG)).toBe(6);
    }
    expect(leaks(fixture('photo-progressive.jpg'))).toContain('MOTION');
    expect(leaks(fixture('photo-meta.png')).length).toBeGreaterThan(0);
    expect(leaks(fixture('photo-meta.webp')).length).toBeGreaterThan(0);
  });

  it('removes GPS, camera, comments and trailing data from JPEGs but keeps the rotation', () => {
    for (const name of ['photo-exif.jpg', 'photo-progressive.jpg']) {
      const clean = stripImageMetadata(fixture(name), 'image/jpeg');
      expect(leaks(clean)).toEqual([]);
      // Only the rotation is left in EXIF: no GPS block, no camera make.
      expect([...jpegExif(clean)!.entries()]).toEqual([[ORIENTATION_TAG, 6]]);
      expect([...clean.subarray(0, 2)]).toEqual([0xff, 0xd8]);
      expect([...clean.subarray(-2)]).toEqual([0xff, 0xd9]);
      // Running it again changes nothing.
      expect(stripImageMetadata(clean, 'image/jpeg').equals(clean)).toBe(true);
    }
  });

  it('removes text, XMP and EXIF chunks from PNGs', () => {
    const clean = stripImageMetadata(fixture('photo-meta.png'), 'image/png');
    expect(leaks(clean)).toEqual([]);
    for (const chunk of ['tEXt', 'iTXt', 'zTXt', 'eXIf']) expect(clean.includes(chunk)).toBe(false);
    expect(clean.subarray(-8, -4).toString('latin1')).toBe('IEND');
  });

  it('removes EXIF and XMP from WebP and fixes the container', () => {
    const clean = stripImageMetadata(fixture('photo-meta.webp'), 'image/webp');
    expect(leaks(clean)).toEqual([]);
    expect(clean.includes('EXIF')).toBe(false);
    expect(clean.readUInt32LE(4)).toBe(clean.length - 8);
    const vp8x = clean.indexOf('VP8X');
    if (vp8x >= 0) expect(clean[vp8x + 8] & 0x0c).toBe(0);
  });

  it('drops chunks and markers it does not recognise, which could hide data', () => {
    const hidden = Buffer.from('hidden-loft-address', 'latin1');
    // PNG: a private chunk just before IEND (the last 12 bytes).
    const png = fixture('photo-meta.png');
    const pngChunk = Buffer.alloc(12 + hidden.length);
    pngChunk.writeUInt32BE(hidden.length, 0);
    pngChunk.write('prVt', 4, 'latin1');
    hidden.copy(pngChunk, 8);
    const pngIn = Buffer.concat([png.subarray(0, -12), pngChunk, png.subarray(-12)]);
    const pngOut = stripImageMetadata(pngIn, 'image/png');
    expect(pngOut.includes(hidden)).toBe(false);
    expect(pngOut.subarray(-8, -4).toString('latin1')).toBe('IEND');
    // WebP: an unknown chunk at the end of the container.
    const webp = fixture('photo-meta.webp');
    const webpChunk = Buffer.alloc(8 + hidden.length + (hidden.length % 2));
    webpChunk.write('UNKN', 0, 'latin1');
    webpChunk.writeUInt32LE(hidden.length, 4);
    hidden.copy(webpChunk, 8);
    const webpIn = Buffer.concat([webp, webpChunk]);
    webpIn.writeUInt32LE(webpIn.length - 8, 4);
    const webpOut = stripImageMetadata(webpIn, 'image/webp');
    expect(webpOut.includes(hidden)).toBe(false);
    expect(webpOut.readUInt32LE(4)).toBe(webpOut.length - 8);
    // JPEG: an extension marker (0xFFF5) straight after the start of the image.
    const jpeg = fixture('photo-exif.jpg');
    const ext = Buffer.alloc(4 + hidden.length);
    ext.writeUInt16BE(0xfff5, 0);
    ext.writeUInt16BE(hidden.length + 2, 2);
    hidden.copy(ext, 4);
    const jpegOut = stripImageMetadata(
      Buffer.concat([jpeg.subarray(0, 2), ext, jpeg.subarray(2)]),
      'image/jpeg',
    );
    expect(jpegOut.includes(hidden)).toBe(false);
  });

  it('rejects damaged files instead of storing them', () => {
    const jpeg = fixture('photo-exif.jpg');
    expect(() => stripImageMetadata(jpeg.subarray(0, 30), 'image/jpeg')).toThrow(
      ImageMetadataError,
    );
    const png = fixture('photo-meta.png');
    expect(() => stripImageMetadata(png.subarray(0, png.length - 20), 'image/png')).toThrow(
      ImageMetadataError,
    );
    expect(() => stripImageMetadata(Buffer.from('not an image'), 'image/webp')).toThrow(
      ImageMetadataError,
    );
  });
});
