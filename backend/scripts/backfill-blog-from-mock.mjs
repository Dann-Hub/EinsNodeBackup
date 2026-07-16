// One-off backfill: seed/enrich BlogPost rows from the public site's mock
// content (frontend/lib/mock-content.ts) so the blog section can run on real
// data.
//
//   node --env-file=.env scripts/backfill-blog-from-mock.mjs [--dry-run]
//
// Behavior per mock post (matched by slug):
//   - row missing  -> INSERT the full post (content converted to Plate nodes,
//     published, publishedAt from the mock date)
//   - row exists   -> fill ONLY NULL metadata (tag/author/excerpt/coverImage/
//     readMins); never touches existing content
// Finally, any remaining BlogPost rows with readMins IS NULL get it computed
// from their own content (same formula as BlogService.estimateReadMins).

import pg from 'pg';
import { blogPosts } from '../../frontend/lib/mock-content.ts';

const dryRun = process.argv.includes('--dry-run');
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}

const toPlate = (blocks) =>
  blocks.map((b) => ({
    type: b.type === 'quote' ? 'blockquote' : b.type,
    children: [{ text: b.text }],
  }));

const countWords = (nodes) => {
  let words = 0;
  const walk = (list) => {
    for (const n of list) {
      if (typeof n.text === 'string') words += n.text.split(/\s+/).filter(Boolean).length;
      else if (Array.isArray(n.children)) walk(n.children);
    }
  };
  walk(nodes ?? []);
  return words;
};
const readMins = (nodes) => Math.max(1, Math.round(countWords(nodes) / 200));

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL.replace('?schema=public', ''),
});
await client.connect();

for (const post of blogPosts) {
  const { rows } = await client.query('SELECT id, "tag", "author", "excerpt", "coverImage", "readMins" FROM "BlogPost" WHERE slug = $1', [post.slug]);
  const content = toPlate(post.content);
  if (rows.length === 0) {
    console.log(`INSERT  ${post.slug}`);
    if (!dryRun) {
      await client.query(
        `INSERT INTO "BlogPost"
           (id, title, slug, excerpt, content, "coverImage", "coverThumb", tag, author, "readMins",
            published, "publishedAt", "createdAt", "updatedAt")
         VALUES (gen_random_uuid(), $1, $2, $3, $4::jsonb, $5, $10, $6, $7, $8, true, $9, NOW(), NOW())`,
        [
          post.title,
          post.slug,
          post.excerpt,
          JSON.stringify(content),
          post.coverUrl,
          post.tag,
          post.author,
          readMins(content),
          new Date(post.date),
          post.coverUrl.replace('w=1600', 'w=800'),
        ],
      );
    }
  } else {
    console.log(`ENRICH  ${post.slug} (fills NULL metadata only)`);
    if (!dryRun) {
      await client.query(
        `UPDATE "BlogPost" SET
           tag = COALESCE(tag, $2),
           author = COALESCE(author, $3),
           excerpt = COALESCE(excerpt, $4),
           "coverImage" = COALESCE("coverImage", $5),
           "coverThumb" = COALESCE("coverThumb", $6),
           "updatedAt" = NOW()
         WHERE id = $1`,
        [rows[0].id, post.tag, post.author, post.excerpt, post.coverUrl,
         post.coverUrl.replace('w=1600', 'w=800')],
      );
    }
  }
}

// Compute readMins for anything still missing it (drafts, editor-authored posts).
const { rows: pending } = await client.query('SELECT id, title, content FROM "BlogPost" WHERE "readMins" IS NULL');
for (const row of pending) {
  const mins = readMins(row.content);
  console.log(`READMIN ${row.title}: ${mins} min`);
  if (!dryRun) {
    await client.query('UPDATE "BlogPost" SET "readMins" = $1 WHERE id = $2', [mins, row.id]);
  }
}

await client.end();
console.log(dryRun ? 'Dry run — nothing written.' : 'Backfill complete.');
