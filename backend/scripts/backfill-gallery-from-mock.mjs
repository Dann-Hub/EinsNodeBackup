// One-off backfill: seed GalleryCollection + GalleryItem rows from the public
// site's mock albums (frontend/lib/mock-content.ts) so /gallery runs on real
// data.
//
//   node --env-file=.env scripts/backfill-gallery-from-mock.mjs [--dry-run]
//
// Skips any collection whose slug already exists. Photos are the mock's
// Unsplash URLs (w=800 variant as the thumbnail); photoCount comes from the
// real item rows, not the mock's inflated numbers.

import pg from 'pg';
import { galleryCollections } from '../../frontend/lib/mock-content.ts';

const dryRun = process.argv.includes('--dry-run');
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL.replace('?schema=public', ''),
});
await client.connect();

for (const col of galleryCollections) {
  const { rows } = await client.query(
    'SELECT id FROM "GalleryCollection" WHERE slug = $1',
    [col.slug],
  );
  if (rows.length > 0) {
    console.log(`SKIP    ${col.slug} (exists)`);
    continue;
  }
  console.log(`INSERT  ${col.slug} (${col.photos.length} photos, ${col.category})`);
  if (dryRun) continue;

  const inserted = await client.query(
    `INSERT INTO "GalleryCollection"
       (id, title, slug, category, "eventDate", "coverImageUrl", published, "sortOrder",
        "createdAt", "updatedAt")
     VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, true, 0, NOW(), NOW())
     RETURNING id`,
    [col.title, col.slug, col.category, col.eventDate ? new Date(col.eventDate) : null, col.coverImageUrl],
  );
  const collectionId = inserted.rows[0].id;
  for (let i = 0; i < col.photos.length; i++) {
    const photo = col.photos[i];
    await client.query(
      `INSERT INTO "GalleryItem"
         (id, caption, "imageUrl", "thumbnailUrl", "sortOrder", "collectionId", "createdAt")
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, NOW())`,
      [
        photo.caption ?? '',
        photo.imageUrl,
        photo.imageUrl.replace('w=1600', 'w=800'),
        i,
        collectionId,
      ],
    );
  }
}

await client.end();
console.log(dryRun ? 'Dry run — nothing written.' : 'Backfill complete.');
