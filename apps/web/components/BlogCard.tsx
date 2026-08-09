import Link from 'next/link';
import { Share2 } from 'lucide-react';
import { T } from '@/lib/public-theme';
import type { PublicBlogPost } from '@/lib/mock-content';

export function AuthorAvatar({ name, size = 34 }: { name: string; size?: number }) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
  return (
    <span
      className="flex flex-none items-center justify-center rounded-full border font-bold"
      style={{
        width: size,
        height: size,
        borderColor: T.line,
        background: T.goldBadgeBg,
        color: T.goldText,
        fontSize: size * 0.34,
      }}
    >
      {initials}
    </span>
  );
}

// Blog listing card: cover, tag, serif title, author avatar + date, share pip.
export default function BlogCard({ post }: { post: PublicBlogPost }) {
  return (
    <Link
      href={`/blog/${post.slug}`}
      className="flex flex-col overflow-hidden rounded-[14px] border bg-[var(--brand-card)] transition-[box-shadow,transform] duration-200 hover:-translate-y-[3px] hover:shadow-[0_20px_40px_-26px_rgba(40,20,10,0.45)]"
      style={{ borderColor: T.line, color: 'inherit' }}
    >
      <div className="h-[200px] overflow-hidden" style={{ background: T.tintDeep }}>
        {post.coverThumbUrl && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={post.coverThumbUrl} alt="" className="h-full w-full object-cover" />
        )}
      </div>
      <div className="flex flex-1 flex-col px-6 pb-[22px] pt-6">
        <div
          className="mb-3 text-[11px] font-bold uppercase tracking-[0.09em]"
          style={{ color: T.goldText }}
        >
          {post.tag}
        </div>
        <h3
          className="f-serif m-0 mb-5 flex-1 text-[20.5px] font-semibold leading-[1.25]"
          style={{ color: T.ink }}
        >
          {post.title}
        </h3>
        <div
          className="flex items-center justify-between gap-[14px] border-t pt-4"
          style={{ borderColor: T.lineSoft }}
        >
          <div className="flex min-w-0 items-center gap-[11px]">
            <AuthorAvatar name={post.author} />
            <div className="min-w-0">
              <div
                className="overflow-hidden text-ellipsis whitespace-nowrap text-[13.5px] font-bold"
                style={{ color: T.inkCard }}
              >
                {post.author}
              </div>
              <div className="text-xs" style={{ color: T.fainter }}>
                {post.date}
              </div>
            </div>
          </div>
          <span
            className="flex h-[34px] w-[34px] flex-none items-center justify-center rounded-full border"
            style={{ borderColor: '#E5DFD3', color: T.faint }}
          >
            <Share2 size={15} />
          </span>
        </div>
      </div>
    </Link>
  );
}
