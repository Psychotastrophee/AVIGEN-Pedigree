import { Router } from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { prisma } from '../lib/db.js';
import { route, HttpError } from '../lib/http.js';
import { requireUser } from '../lib/auth.js';
import { ImageMetadataError, stripImageMetadata } from '../lib/imageMetadata.js';
import { deleteFiles, putFile, sendFile } from '../lib/storage.js';
import { assertStorageRoom } from '../lib/quotas.js';

const MAX_PHOTOS_PER_BIRD = 24;
/**
 * Hosts such as Vercel refuse request bodies over 4.5 MB, so one photo of up to
 * 4 MB is the most a single upload can carry; the site sends photos one at a time.
 */
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const router = Router();
const accepted = ['image/png', 'image/jpeg', 'image/webp'];
const uploader = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_r, file, cb) => cb(null, accepted.includes(file.mimetype)),
  limits: { fileSize: MAX_PHOTO_BYTES, files: 8 },
});
const extension = (mime: string) =>
  mime === 'image/png' ? '.png' : mime === 'image/webp' ? '.webp' : '.jpg';
function hasValidImageSignature(bytes: Buffer, mime: string) {
  if (mime === 'image/png')
    return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mime === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === 'image/webp')
    return bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  return false;
}
function allowed(
  req: Express.Request,
  b: { ownerId: string | null; visibility: string; verificationStatus: string },
) {
  return (
    (!!req.authUser && (req.authUser.role === 'ADMIN' || b.ownerId === req.authUser.id)) ||
    (b.visibility === 'PUBLIC' && b.verificationStatus === 'VERIFIED')
  );
}
router.get(
  '/:id',
  route(async (req, res) => {
    const img = await prisma.birdImage.findUnique({
      where: { id: req.params.id },
      include: { bird: true },
    });
    if (!img || !allowed(req, img.bird)) throw new HttpError(404, 'Image not found.');
    res.setHeader(
      'Cache-Control',
      img.bird.visibility === 'PUBLIC' && img.bird.verificationStatus === 'VERIFIED'
        ? 'public, max-age=3600'
        : 'private, no-store',
    );
    await sendFile(res, img.fileName);
  }),
);
router.post(
  '/birds/:id',
  requireUser,
  uploader.array('images', 8),
  route(async (req, res) => {
    const bird = await prisma.bird.findUnique({ where: { id: req.params.id } });
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (
      !bird ||
      (req.authUser!.role !== 'ADMIN' &&
        (bird.ownerId !== req.authUser!.id || bird.verificationStatus === 'VERIFIED'))
    )
      throw new HttpError(403, 'You cannot modify this bird.');
    if (!files.length) throw new HttpError(400, 'Choose PNG, JPEG or WebP photos up to 4 MB each.');
    if (files.some((f) => !hasValidImageSignature(f.buffer, f.mimetype)))
      throw new HttpError(400, 'One or more uploads are not valid image files.');
    const existing = await prisma.birdImage.count({ where: { birdId: bird.id } });
    if (existing + files.length > MAX_PHOTOS_PER_BIRD)
      throw new HttpError(
        400,
        `A bird can have up to ${MAX_PHOTOS_PER_BIRD} photos. Remove some before adding more.`,
      );
    // Remove hidden metadata (GPS position, camera, dates) before anything is stored for good.
    let cleaned: Buffer[];
    try {
      cleaned = files.map((f) => stripImageMetadata(f.buffer, f.mimetype));
    } catch (err) {
      if (err instanceof ImageMetadataError)
        throw new HttpError(400, 'One or more photos could not be read. Try saving them again.');
      throw err;
    }
    await assertStorageRoom(
      bird.ownerId,
      cleaned.reduce((n, b) => n + b.length, 0),
    );
    const created = [];
    for (const [i, f] of files.entries()) {
      const key = randomUUID() + extension(f.mimetype);
      await putFile(key, f.mimetype, cleaned[i]);
      created.push(
        await prisma.birdImage.create({
          data: {
            birdId: bird.id,
            fileName: key,
            mimeType: f.mimetype,
            alt: bird.name,
            isPrimary: existing === 0 && i === 0,
          },
        }),
      );
    }
    res.status(201).json({ items: created });
  }),
);
router.delete(
  '/:id',
  requireUser,
  route(async (req, res) => {
    const image = await prisma.birdImage.findUnique({
      where: { id: req.params.id },
      include: { bird: true },
    });
    if (
      !image ||
      !(
        req.authUser!.role === 'ADMIN' ||
        (image.bird.ownerId === req.authUser!.id && image.bird.verificationStatus !== 'VERIFIED')
      )
    )
      throw new HttpError(404, 'Image not found or no permission.');
    await prisma.birdImage.delete({ where: { id: image.id } });
    await deleteFiles([image.fileName]);
    res.json({ ok: true });
  }),
);
export default router;
