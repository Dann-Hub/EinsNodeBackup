// One-off backfill: generate the 640px AVIF thumbnail rendition for
// GalleryItem rows created before thumbnailUrl existed (see
// StorageService.uploadImageWithThumbnail — this mirrors its output).
//
//   node --env-file=../.env scripts/backfill-gallery-thumbnails.mjs [--dry-run]
//
// Needs DATABASE_URL (the DB whose rows to backfill) and GCS write access
// via Application Default Credentials. The bucket is taken from each row's
// imageUrl, so the same script works against any environment's DB. GIFs
// are skipped (a static AVIF frame would kill the animation), like the
// live upload path.

import { randomUUID } from 'node:crypto';
import { Storage } from '@google-cloud/storage';
import pg from 'pg';
import sharp from 'sharp';

const THUMBNAIL_WIDTH = 640;
const THUMBNAIL_QUALITY = 50;
const GCS_PREFIX = 'https://storage.googleapis.com/';

const dryRun = process.argv.includes('--dry-run');
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const storage = new Storage();

const { rows } = await pool.query(
  `SELECT id, caption, "imageUrl" FROM "GalleryItem"
   WHERE "thumbnailUrl" IS NULL AND "imageUrl" LIKE $1
   ORDER BY "createdAt"`,
  [`${GCS_PREFIX}%`],
);
console.log(`${rows.length} item(s) without a thumbnail${dryRun ? ' (dry run)' : ''}`);

let done = 0;
let skipped = 0;
for (const row of rows) {
  const label = `${row.id} (${row.caption})`;
  try {
    const [bucketName, ...pathParts] = row.imageUrl
      .slice(GCS_PREFIX.length)
      .split('/');
    const objectPath = decodeURIComponent(pathParts.join('/'));
    if (objectPath.toLowerCase().endsWith('.gif')) {
      console.log(`skip (gif): ${label}`);
      skipped++;
      continue;
    }

    if (dryRun) {
      console.log(`would backfill: ${label} <- ${bucketName}/${objectPath}`);
      done++;
      continue;
    }

    const [original] = await storage
      .bucket(bucketName)
      .file(objectPath)
      .download();
    const thumb = await sharp(original)
      .rotate()
      .resize({ width: THUMBNAIL_WIDTH, withoutEnlargement: true })
      .avif({ quality: THUMBNAIL_QUALITY })
      .toBuffer();

    const folder = objectPath.includes('/')
      ? objectPath.slice(0, objectPath.lastIndexOf('/'))
      : '';
    const destination = `${folder ? `${folder}/` : ''}thumbs/${randomUUID()}.avif`;
    await storage.bucket(bucketName).file(destination).save(thumb, {
      contentType: 'image/avif',
      resumable: false,
    });
    const thumbnailUrl = `${GCS_PREFIX}${bucketName}/${destination}`;

    await pool.query(
      'UPDATE "GalleryItem" SET "thumbnailUrl" = $1 WHERE id = $2',
      [thumbnailUrl, row.id],
    );
    done++;
    console.log(`ok (${done}/${rows.length}): ${label}`);
  } catch (err) {
    skipped++;
    console.error(`FAILED: ${label}: ${err.message}`);
  }
}

console.log(`done: ${done} backfilled, ${skipped} skipped/failed`);
await pool.end();
