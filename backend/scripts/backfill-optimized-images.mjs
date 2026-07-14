// One-off backfill: convert pre-existing spotlight portraits and homepage
// hero images to the AVIF renditions new uploads get (see
// StorageService.uploadOptimizedImage). The stored URL is *replaced* with
// the AVIF's URL (originals stay in the bucket, just unreferenced) —
// matching the live upload paths, which only store the rendition.
//
//   node --env-file=../.env scripts/backfill-optimized-images.mjs [--dry-run]
//
// Needs DATABASE_URL and GCS write access via Application Default
// Credentials. Buckets are taken from each stored URL. GIFs and non-GCS
// URLs are left alone.

import { randomUUID } from 'node:crypto';
import { Storage } from '@google-cloud/storage';
import pg from 'pg';
import sharp from 'sharp';

const SPOTLIGHT_WIDTH = 800;
const SPOTLIGHT_QUALITY = 50;
const HERO_WIDTH = 2000;
const HERO_QUALITY = 60;
const GCS_PREFIX = 'https://storage.googleapis.com/';

const dryRun = process.argv.includes('--dry-run');
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const storage = new Storage();

// Fetches a GCS-hosted image, re-encodes it as a resized AVIF next to the
// original, and returns the new URL — or null when it should be left alone.
async function optimize(url, width, quality, label) {
  if (!url || !url.startsWith(GCS_PREFIX)) return null;
  if (url.toLowerCase().endsWith('.avif')) return null; // already done
  const [bucketName, ...pathParts] = url.slice(GCS_PREFIX.length).split('/');
  const objectPath = decodeURIComponent(pathParts.join('/'));
  if (objectPath.toLowerCase().endsWith('.gif')) {
    console.log(`skip (gif): ${label}`);
    return null;
  }
  if (dryRun) {
    console.log(`would optimize: ${label} <- ${bucketName}/${objectPath}`);
    return null;
  }

  const [original] = await storage
    .bucket(bucketName)
    .file(objectPath)
    .download();
  const avif = await sharp(original)
    .rotate()
    .resize({ width, withoutEnlargement: true })
    .avif({ quality })
    .toBuffer();

  const folder = objectPath.includes('/')
    ? objectPath.slice(0, objectPath.lastIndexOf('/'))
    : '';
  const destination = `${folder ? `${folder}/` : ''}thumbs/${randomUUID()}.avif`;
  await storage.bucket(bucketName).file(destination).save(avif, {
    contentType: 'image/avif',
    resumable: false,
  });
  console.log(
    `ok: ${label} (${(original.length / 1024).toFixed(0)}KB -> ${(avif.length / 1024).toFixed(0)}KB)`,
  );
  return `${GCS_PREFIX}${bucketName}/${destination}`;
}

// --- Spotlights -------------------------------------------------------

const spotlights = await pool.query(
  'SELECT id, type, "photoUrl" FROM "Spotlight" WHERE "photoUrl" IS NOT NULL',
);
for (const row of spotlights.rows) {
  try {
    const next = await optimize(
      row.photoUrl,
      SPOTLIGHT_WIDTH,
      SPOTLIGHT_QUALITY,
      `spotlight ${row.type}`,
    );
    if (next) {
      await pool.query('UPDATE "Spotlight" SET "photoUrl" = $1 WHERE id = $2', [
        next,
        row.id,
      ]);
    }
  } catch (err) {
    console.error(`FAILED: spotlight ${row.type}: ${err.message}`);
  }
}

// --- Hero images (SystemSetting values) --------------------------------

const HERO_IMAGE_KEY = 'HERO_IMAGE_URL';
const HERO_IMAGES_KEY = 'HERO_IMAGE_URLS';

const settings = await pool.query(
  'SELECT id, key, value FROM "SystemSetting" WHERE key = ANY($1)',
  [[HERO_IMAGE_KEY, HERO_IMAGES_KEY]],
);
for (const row of settings.rows) {
  try {
    let nextValue = null;
    if (row.key === HERO_IMAGE_KEY) {
      nextValue = await optimize(
        row.value,
        HERO_WIDTH,
        HERO_QUALITY,
        'hero (legacy single)',
      );
    } else {
      const urls = JSON.parse(row.value);
      if (!Array.isArray(urls)) continue;
      let changed = false;
      const next = [];
      for (const [i, url] of urls.entries()) {
        const optimized = await optimize(
          url,
          HERO_WIDTH,
          HERO_QUALITY,
          `hero ${i + 1}/${urls.length}`,
        );
        next.push(optimized ?? url);
        if (optimized) changed = true;
      }
      if (changed) nextValue = JSON.stringify(next);
    }
    if (nextValue) {
      await pool.query('UPDATE "SystemSetting" SET value = $1 WHERE id = $2', [
        nextValue,
        row.id,
      ]);
    }
  } catch (err) {
    console.error(`FAILED: setting ${row.key}: ${err.message}`);
  }
}

console.log('done');
await pool.end();
