/**
 * Photo files (design section 9). Every stored photo is two JPEGs in the
 * photos directory, named by the photo row's id:
 *   <id>.jpg        full size, longest edge at most 1600px
 *   <id>-thumb.jpg  thumbnail, longest edge at most 400px
 * Rotation from EXIF is applied and all metadata (including location) stripped.
 * Served at /photos/<file> (see app.ts), matching serverPhotoUrls in shared/views.
 *
 * Site icons (design section 9) live beside them as <icon id>.png, already
 * made into the stored 64×64 PNG by site-icons.ts.
 */
import { mkdirSync } from 'node:fs';
import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp, { type Sharp } from 'sharp';
import type { Context } from 'hono';
import { HttpError } from './errors';

/** Largest upload accepted. The browser downsizes first, so real uploads are far smaller. */
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
/** An upload request: the photo and the form wrapping around it. */
export const MAX_UPLOAD_REQUEST_BYTES = MAX_UPLOAD_BYTES + 64 * 1024;

export interface PhotoStore {
  /** Decode, rotate, strip, resize and write both files. Throws `invalid` for non-images. */
  save(id: string, image: Uint8Array): Promise<void>;
  /** Delete both files; missing files are fine. */
  remove(id: string): Promise<void>;
  /** Write a site icon's PNG (from `iconPng`) as `<id>.png`. */
  saveIcon(id: string, png: Uint8Array): Promise<void>;
  /** Delete a site icon's file; a missing file is fine. */
  removeIcon(id: string): Promise<void>;
  readonly dir: string;
}

export function createPhotoStore(dir: string): PhotoStore {
  // Synchronous on purpose: the store is made once at startup, and a pending
  // mkdir that nothing awaits (no photo saved yet) would outlive its caller and
  // reject unhandled if the data directory went away first (as a test's temp
  // directory does).
  mkdirSync(dir, { recursive: true });
  const paths = (id: string) => ({
    full: join(dir, `${id}.jpg`),
    thumb: join(dir, `${id}-thumb.jpg`),
  });

  return {
    dir,
    async save(id, image) {
      if (image.byteLength > MAX_UPLOAD_BYTES) {
        throw new HttpError('invalid', 'That photo is too large (15 MB at most).');
      }
      let base: Sharp;
      try {
        base = sharp(image, { failOn: 'error' }).rotate();
        await base.metadata();
      } catch {
        throw new HttpError('invalid', 'That file is not a photo we can read.');
      }
      const resize = (edge: number) =>
        base
          .clone()
          .resize(edge, edge, { fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 82, mozjpeg: true })
          .toBuffer();
      try {
        const [full, thumb] = await Promise.all([resize(1600), resize(400)]);
        const p = paths(id);
        await writeFile(p.full, full);
        await writeFile(p.thumb, thumb);
      } catch (e) {
        if (e instanceof HttpError) throw e;
        throw new HttpError('invalid', 'That file is not a photo we can read.');
      }
    },
    async remove(id) {
      const p = paths(id);
      await Promise.all([rm(p.full, { force: true }), rm(p.thumb, { force: true })]);
    },
    async saveIcon(id, png) {
      await writeFile(join(dir, `${id}.png`), png);
    },
    async removeIcon(id) {
      await rm(join(dir, `${id}.png`), { force: true });
    },
  };
}

/**
 * The image from a multipart upload (form field `file`), for the photo routes.
 * Throws `invalid` when it is missing or too large.
 */
export async function readUpload(c: Context): Promise<Uint8Array> {
  const length = Number(c.req.header('content-length') ?? 0);
  if (length > MAX_UPLOAD_REQUEST_BYTES) {
    throw new HttpError('invalid', 'That photo is too large (15 MB at most).');
  }
  let form: Record<string, unknown>;
  try {
    form = await c.req.parseBody();
  } catch {
    throw new HttpError('invalid', 'Expected a photo upload.');
  }
  const file = form.file;
  if (!(file instanceof Blob))
    throw new HttpError('invalid', 'Expected a photo in the `file` field.');
  return new Uint8Array(await file.arrayBuffer());
}
