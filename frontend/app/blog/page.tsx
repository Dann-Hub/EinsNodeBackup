import Link from 'next/link';
import PublicShell from '@/components/PublicShell';
import BlogCard from '@/components/BlogCard';
import NewsletterForm from '@/components/NewsletterForm';
import { Section, SectionHeading } from '@/components/SectionShell';
import { blogPostsAsPublic } from '@/lib/mock-content';
import { getBlogPosts } from '@/lib/public-api';
import { T } from '@/lib/public-theme';
import { getBranding } from '@/lib/branding';
import type { Metadata } from 'next';

export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBranding();
  return {
    title: 'Blog',
    description: `Insights, innovations, and member experiences from the heart of the ${brand.name} community.`,
    alternates: { canonical: '/blog' },
  };
}

const heroImage =
  'https://images.unsplash.com/photo-1540575467063-178a50c2df87?q=80&w=2200&auto=format&fit=crop';

export default async function BlogPage() {
  // Live posts when the backend has them, mock fallback otherwise. The hero
  // is the admin-flagged featured post, falling back to the latest.
  const [apiPosts, brand] = await Promise.all([getBlogPosts(), getBranding()]);
  const posts = apiPosts.length > 0 ? apiPosts : blogPostsAsPublic;
  const featured = posts.find((p) => p.featured) ?? posts[0];
  const rest = posts.filter((p) => p.slug !== featured.slug);

  return (
    <PublicShell>
      {/* HERO */}
      <section className="relative overflow-hidden border-b" style={{ borderColor: T.line }}>
        <div className="absolute inset-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={heroImage} alt="" className="h-full w-full object-cover" />
        </div>
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: 'linear-gradient(to bottom,rgba(30,14,16,0.72),rgba(30,14,16,0.58))' }}
        />
        <div className="g-pad g-section relative mx-auto max-w-[1180px] px-10 py-[120px] text-center">
          <div
            className="mb-[22px] text-[12.5px] font-bold uppercase tracking-[0.16em]"
            style={{ color: T.goldLight }}
          >
            {brand.name} Blog
          </div>
          <h1 className="f-serif m-0 mb-5 text-[60px] font-semibold leading-[1.04] tracking-[-0.015em] text-white max-[860px]:text-[38px]">
            Explore our <span style={{ color: T.goldLight }}>latest</span> blog posts
          </h1>
          <p
            className="mx-auto my-0 max-w-[34em] text-lg leading-[1.6]"
            style={{ color: 'rgba(255,255,255,0.86)' }}
          >
            Insights, innovations, and member experiences from the heart of the {brand.name}{' '}
            community.
          </p>
        </div>
      </section>

      {/* FEATURED POST */}
      <Section paddingY="py-[84px]">
        <div className="g-split grid grid-cols-[1fr_1.15fr] items-center gap-14">
          <div>
            <div
              className="mb-[22px] inline-block rounded-full px-[13px] py-[6px] text-[11.5px] font-bold uppercase tracking-[0.12em]"
              style={{ background: T.goldBadgeBg, color: T.goldText }}
            >
              Featured
            </div>
            <h2
              className="f-serif m-0 mb-[18px] text-[40px] font-semibold leading-[1.1] tracking-[-0.01em] max-[860px]:text-[30px]"
              style={{ color: T.ink }}
            >
              {featured.title}
            </h2>
            <div className="mb-5 h-[3px] w-14" style={{ background: T.gold }} />
            <p className="m-0 mb-[30px] max-w-[34em] text-[17px] leading-[1.7]" style={{ color: T.body }}>
              {featured.excerpt}
            </p>
            <Link
              href={`/blog/${featured.slug}`}
              className="inline-block rounded-[9px] px-[30px] py-[14px] text-[15.5px] font-bold"
              style={{ background: T.goldCta, color: T.goldCtaText }}
            >
              Read more
            </Link>
          </div>
          <div
            className="g-split-photo overflow-hidden rounded-[16px] shadow-[0_24px_50px_-28px_rgba(40,20,10,0.4)]"
            style={{ background: T.tintDeep }}
          >
            {featured.coverUrl && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={featured.coverUrl}
                alt={featured.title}
                className="h-[420px] w-full object-cover max-[860px]:h-[260px]"
              />
            )}
          </div>
        </div>
      </Section>

      {/* RECENT POSTS */}
      <Section tinted>
        <SectionHeading title="Recent blog posts" viewAll={{ href: '/blog', label: 'All posts' }} />
        <div className="g-grid3 grid grid-cols-3 gap-[26px]">
          {rest.map((post) => (
            <BlogCard key={post.slug} post={post} />
          ))}
        </div>
      </Section>

      {/* NEWSLETTER */}
      <Section paddingY="py-16">
        <div className="g-newsletter flex flex-wrap items-center justify-between gap-10">
          <div>
            <h2 className="f-serif m-0 mb-[6px] text-[30px] font-semibold" style={{ color: T.ink }}>
              Never miss a post
            </h2>
            <p className="m-0 text-base" style={{ color: T.muted }}>
              Get new stories and announcements straight to your inbox.
            </p>
          </div>
          <NewsletterForm />
        </div>
      </Section>
    </PublicShell>
  );
}
