import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Value } from 'platejs';
import PublicShell from '@/components/PublicShell';
import BlogContent from '@/components/BlogContent';
import { AuthorAvatar } from '@/components/BlogCard';
import { blogPostsAsPublic } from '@/lib/mock-content';
import type { PublicBlogPost } from '@/lib/mock-content';
import { getBlogPost, getBlogPosts } from '@/lib/public-api';
import { T } from '@/lib/public-theme';
import { getBranding } from '@/lib/branding';

interface PageProps {
  params: Promise<{ slug: string }>;
}

// Live post when the backend has it; mock fallback otherwise (same rule as
// the /blog index).
async function loadPost(slug: string): Promise<PublicBlogPost | null> {
  const real = await getBlogPost(slug);
  if (real) return real;
  return blogPostsAsPublic.find((p) => p.slug === slug) ?? null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await loadPost(slug);
  if (!post) return { title: 'Blog' };
  return {
    title: post.title,
    description: post.excerpt,
    alternates: { canonical: `/blog/${slug}` },
    openGraph: {
      title: post.title,
      description: post.excerpt,
      images: post.coverUrl ? [{ url: post.coverUrl, alt: post.title }] : undefined,
    },
  };
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;
  const post = await loadPost(slug);
  if (!post) notFound();

  const [apiPosts, brand] = await Promise.all([getBlogPosts(), getBranding()]);
  const allPosts = apiPosts.length > 0 ? apiPosts : blogPostsAsPublic;
  const popular = allPosts.filter((p) => p.slug !== slug).slice(0, 3);

  return (
    <PublicShell>
      {/* ARTICLE HEAD */}
      <div className="g-pad mx-auto max-w-[800px] px-10 pt-16 text-center">
        <div className="mb-[22px] flex items-center justify-center gap-3">
          <span style={{ color: T.gold, fontSize: 15 }}>★</span>
          <span
            className="text-[12.5px] font-bold uppercase tracking-[0.14em]"
            style={{ color: T.goldText }}
          >
            {post.author}
          </span>
          <span style={{ color: T.gold, fontSize: 15 }}>★</span>
        </div>
        <h1
          className="f-serif m-0 mb-6 text-[48px] font-semibold leading-[1.12] tracking-[-0.015em] max-[860px]:text-[32px]"
          style={{ color: T.ink }}
        >
          {post.title}
        </h1>
        <p
          className="mx-auto mb-[34px] mt-0 max-w-[34em] text-[18.5px] leading-[1.65]"
          style={{ color: T.bodySoft }}
        >
          {post.excerpt}
        </p>
        <div className="mb-3 flex items-center justify-center gap-[10px]">
          <span className="h-[6px] w-[6px] rounded-full" style={{ background: T.gold }} />
          <span className="h-[3px] w-11" style={{ background: T.gold }} />
        </div>
      </div>

      {/* BODY */}
      <div className="g-pad mx-auto max-w-[760px] px-10 pb-[88px] pt-9">
        <article>
          {post.coverUrl && (
            <div className="mb-11 overflow-hidden rounded-[16px] shadow-[0_24px_50px_-30px_rgba(40,20,10,0.4)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={post.coverUrl}
                alt={post.title}
                className="h-[540px] w-full object-cover max-[860px]:h-[280px]"
              />
            </div>
          )}

          <BlogContent content={post.content as Value} />

          {/* AUTHOR / SHARE */}
          <div
            className="mt-12 flex flex-wrap items-center justify-between gap-5 border-t pt-7"
            style={{ borderColor: T.line }}
          >
            <div className="flex items-center gap-[14px]">
              <AuthorAvatar name={post.author} size={52} />
              <div>
                <div className="text-base font-bold" style={{ color: T.inkCard }}>
                  {post.author}
                </div>
                <div className="text-[13.5px]" style={{ color: T.fainter }}>
                  {brand.name} Contributor · {post.date}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-[10px]">
              <span
                className="mr-1 text-[13px] font-bold uppercase tracking-[0.06em]"
                style={{ color: T.fainter }}
              >
                Share
              </span>
              {['W', 'X', 'in'].map((label) => (
                <a
                  key={label}
                  href="#"
                  className="flex h-[38px] w-[38px] items-center justify-center rounded-full border text-[13px] font-bold transition-colors hover:bg-[#6E1423] hover:text-white"
                  style={{ borderColor: '#E5DFD3', color: T.maroon }}
                >
                  {label}
                </a>
              ))}
            </div>
          </div>
        </article>
      </div>

      {/* POPULAR POSTS */}
      <section className="border-b border-t" style={{ background: T.tint, borderColor: T.line }}>
        <div className="g-pad g-section mx-auto max-w-[1180px] px-10 py-[76px]">
          <div className="mb-9 flex flex-wrap items-baseline justify-between gap-6">
            <h2 className="f-serif m-0 text-[32px] font-semibold" style={{ color: T.ink }}>
              Popular posts
            </h2>
            <Link href="/blog" className="text-[15px] font-semibold" style={{ color: T.maroon }}>
              All posts →
            </Link>
          </div>
          <div className="g-grid3 grid grid-cols-3 gap-[26px]">
            {popular.map((p) => (
              <Link
                key={p.slug}
                href={`/blog/${p.slug}`}
                className="flex flex-col overflow-hidden rounded-[14px] border bg-[var(--brand-card)] transition-[box-shadow,transform] duration-200 hover:-translate-y-[3px] hover:shadow-[0_20px_40px_-26px_rgba(40,20,10,0.45)]"
                style={{ borderColor: T.line, color: 'inherit' }}
              >
                <div className="h-[170px] overflow-hidden" style={{ background: T.tintDeep }}>
                  {p.coverThumbUrl && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={p.coverThumbUrl} alt="" className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="px-[22px] pb-6 pt-[22px]">
                  <div
                    className="mb-[11px] text-[10.5px] font-bold uppercase tracking-[0.09em]"
                    style={{ color: T.goldText }}
                  >
                    {p.tag}
                  </div>
                  <div
                    className="f-serif text-[19px] font-semibold leading-[1.28]"
                    style={{ color: T.ink }}
                  >
                    {p.title}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
