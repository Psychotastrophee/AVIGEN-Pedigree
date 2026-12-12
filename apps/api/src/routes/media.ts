import { Router } from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { mkdir, unlink, open, readFile, writeFile } from 'node:fs/promises';
import { prisma } from '../lib/db.js';
import { route, HttpError } from '../lib/http.js';
import { requireUser } from '../lib/auth.js';
import { ImageMetadataError, stripImageMetadata } from '../lib/imageMetadata.js';

const MAX_PHOTOS_PER_BIRD = 24;
const router = Router();
const dir = resolve(process.cwd(), '../../uploads');
void mkdir(dir, { recursive: true });
const accepted = ['image/png', 'image/jpeg', 'image/webp'];
const uploader = multer({
  storage: multer.diskStorage({
    destination: dir,
    filename: (_r, file, cb) =>
      cb(
        null,
        randomUUID() +
          (file.mimetype === 'image/png'
            ? '.png'
            : file.mimetype === 'image/webp'
              ? '.webp'
              : '.jpg'),
      ),
  }),
  fileFilter: (_r, file, cb) => cb(null, accepted.includes(file.mimetype)),
  limits: { fileSize: 5 * 1024 * 1024, files: 8 },
});
async function hasValidImageSignature(path: string, mime: string) {
  const fh = await open(path, 'r');
  try {
    const bytes = Buffer.alloc(16);
    await fh.read(bytes, 0, 16, 0);
    if (mime === 'image/png')
      return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    if (mime === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    if (mime === 'image/webp')
      return bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
    return false;
  } finally {
    await fh.close();
  }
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
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.type(img.mimeType);
    res.sendFile(resolve(dir, img.fileName));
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
    ) {
      await Promise.all(files.map((f) => unlink(f.path).catch(() => {})));
      throw new HttpError(403, 'You cannot modify this bird.');
    }
    if (!files.length) throw new HttpError(400, 'Choose up to 8 PNG, JPEG or WebP photos.');
    const valid = await Promise.all(
      files.map((f) => hasValidImageSignature(f.path, f.mimetype).catch(() => false)),
    );
    if (valid.some((ok) => !ok)) {
      await Promise.all(files.map((f) => unlink(f.path).catch(() => {})));
      throw new HttpError(400, 'One or more uploads are not valid image files.');
    }
    const existing = await prisma.birdImage.count({ where: { birdId: bird.id } });
    if (existing + files.length > MAX_PHOTOS_PER_BIRD) {
      await Promise.all(files.map((f) => unlink(f.path).catch(() => {})));
      throw new HttpError(
        400,
        `A bird can have up to ${MAX_PHOTOS_PER_BIRD} photos. Remove some before adding more.`,
      );
    }
    // Remove hidden metadata (GPS position, camera, dates) before anything is stored for good.
    try {
      await Promise.all(
        files.map(async (f) =>
          writeFile(f.path, stripImageMetadata(await readFile(f.path), f.mimetype)),
        ),
      );
    } catch (err) {
      await Promise.all(files.map((f) => unlink(f.path).catch(() => {})));
      if (err instanceof ImageMetadataError)
        throw new HttpError(400, 'One or more photos could not be read. Try saving them again.');
      throw err;
    }
    const created = await Promise.all(
      files.map((f, i) =>
        prisma.birdImage.create({
          data: {
            birdId: bird.id,
            fileName: f.filename,
            mimeType: f.mimetype,
            alt: bird.name,
            isPrimary: existing === 0 && i === 0,
          },
        }),
      ),
    );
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
    await unlink(resolve(dir, image.fileName)).catch(() => {});
    res.json({ ok: true });
  }),
);
export default router;
