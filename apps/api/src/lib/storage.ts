import type { Response } from 'express';
import { prisma } from './db.js';

/**
 * Uploaded files live in the database (StoredFile), not on disk: hosted
 * servers such as Vercel have no lasting disk, and serving every file through
 * the API keeps the usual permission checks in charge of who sees it.
 */
export async function putFile(key: string, mimeType: string, data: Buffer) {
  await prisma.storedFile.create({ data: { key, mimeType, data: new Uint8Array(data) } });
}

/** Sends a stored file, or a 404 when it is missing. Caller sets Cache-Control first. */
export async function sendFile(res: Response, key: string) {
  const file = await prisma.storedFile.findUnique({ where: { key } });
  if (!file) return res.status(404).json({ error: 'File not found.' });
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.type(file.mimeType).send(Buffer.from(file.data));
}

/** Deletes stored files; keys that are already gone are ignored. */
export async function deleteFiles(keys: (string | null | undefined)[]) {
  const list = keys.filter((k): k is string => !!k);
  if (list.length) await prisma.storedFile.deleteMany({ where: { key: { in: list } } });
}
