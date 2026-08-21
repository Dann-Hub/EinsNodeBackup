import type { Announcement } from '@/components/AnnouncementsGrid';
import type { EventItem } from '@/components/EventsGrid';
import type { GalleryItem } from '@/lib/public-content';
import type {
  ArchivedExecutive,
  EventDetail,
  GalleryCollection as PublicGalleryCollection,
  Opportunity,
  PublicBlogPost,
  Spotlight,
} from '@/lib/mock-content';
import { getMemberPhotoUrl } from '@/utils/memberPhoto';

// These helpers fetch on the server, where a relative /api base (used by the
// browser via the same-origin rewrite proxy) is not a valid fetch URL — talk
// to the backend directly instead.
//
// Public pages using these are prerendered at *build* time and revalidated
// per-instance at runtime; on scale-to-zero Cloud Run a cold instance serves
// the build-baked HTML first, so content changes (e.g. swapped hero images)
// only reliably appear after the next frontend image rebuild — a
// backend-only push cache-hits the `next build` Docker layer and keeps the
// old prerender.
const API_URL = process.env.BACKEND_INTERNAL_API_URL
    || (process.env.NEXT_PUBLIC_BACKEND_API_URL?.startsWith('http')
        ? process.env.NEXT_PUBLIC_BACKEND_API_URL
        : 'http://localhost:3001/api');
const REVALIDATE_SECONDS = 60;

interface AnnouncementDto {
  title: string;
  createdAt: string;
}

interface EventDto {
  title: string;
  description: string | null;
  category: string | null;
  excerpt: string | null;
  venue: string | null;
  thumbnailUrl: string | null;
  startDate: string;
}

interface ExecutiveDto {
  id: string;
  linkedinUrl: string | null;
  xUrl: string | null;
  member: {
    firstName: string;
    otherNames?: string[];
    lastName: string;
    photoUrl: string | null;
    referenceNumber: string | null;
    programme: string | null;
  };
  position: {
    title: string;
  };
}

export interface HomeStats {
  memberCount: number;
  chapterCount: number | null;
  foundingYear: number | null;
}

export interface Leader {
  id: string;
  name: string;
  role: string;
  photoUrl: string | null;
  program?: string;
  linkedinUrl?: string;
  xUrl?: string;
}

// Fixed to UTC so the rendered date doesn't shift with the server's local
// timezone config — otherwise the same announcement/event can display a
// different day depending on where it's deployed.
function formatAnnouncementDate(iso: string): string {
  return new Date(iso)
    .toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric', timeZone: 'UTC' })
    .toUpperCase();
}

function formatEventDate(iso: string): string {
  return new Date(iso)
    .toLocaleDateString('en-US', { month: 'short', day: '2-digit', timeZone: 'UTC' })
    .toUpperCase();
}

export async function getAnnouncements(): Promise<Announcement[]> {
  try {
    const res = await fetch(`${API_URL}/announcements/published`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return [];
    const data: AnnouncementDto[] = await res.json();
    return data.map((a) => ({ date: formatAnnouncementDate(a.createdAt), text: a.title }));
  } catch {
    return [];
  }
}

export async function getEvents(): Promise<EventItem[]> {
  try {
    const res = await fetch(`${API_URL}/events/upcoming`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return [];
    const data: EventDto[] = await res.json();
    return data.map((e) => ({
      date: formatEventDate(e.startDate),
      title: e.title,
      location: e.venue || 'Location TBA',
      thumbnailUrl: e.thumbnailUrl,
    }));
  } catch {
    return [];
  }
}

export async function getLeadership(): Promise<Leader[]> {
  try {
    const res = await fetch(`${API_URL}/executives?current=true`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return [];
    const data: ExecutiveDto[] = await res.json();
    return data.map((e) => ({
      id: e.id,
      name: `${e.member.firstName} ${e.member.otherNames} ${e.member.lastName}`.trim(),
      role: e.position.title,
      photoUrl: getMemberPhotoUrl(e.member),
      program: e.member.programme ?? undefined,
      linkedinUrl: e.linkedinUrl ?? undefined,
      xUrl: e.xUrl ?? undefined,
    }));
  } catch {
    return [];
  }
}

export async function getStats(): Promise<HomeStats> {
  try {
    const res = await fetch(`${API_URL}/home/stats`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return { memberCount: 0, chapterCount: null, foundingYear: null };
    return await res.json();
  } catch {
    return { memberCount: 0, chapterCount: null, foundingYear: null };
  }
}

export async function getHeroImageUrl(): Promise<string | null> {
  try {
    const res = await fetch(`${API_URL}/home/hero-image`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return null;
    const data: { url: string | null } = await res.json();
    return data.url;
  } catch {
    return null;
  }
}

export async function getHeroImageUrls(): Promise<string[]> {
  try {
    const res = await fetch(`${API_URL}/home/hero-images`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return [];
    const data: { urls: string[] } = await res.json();
    return data.urls;
  } catch {
    return [];
  }
}

export async function getPastEvents(): Promise<EventItem[]> {
  try {
    const res = await fetch(`${API_URL}/events/past`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return [];
    const data: EventDto[] = await res.json();
    return data.map((e) => ({
      date: formatEventDate(e.startDate),
      title: e.title,
      location: e.venue || 'Location TBA',
      thumbnailUrl: e.thumbnailUrl,
      status: 'Completed',
    }));
  } catch {
    return [];
  }
}

export interface PublicEventStats {
  thisYear: number;
  upcoming: number;
}

export async function getPublicEventStats(): Promise<PublicEventStats | null> {
  try {
    const res = await fetch(`${API_URL}/events/stats/public`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return null;
    return (await res.json()) as PublicEventStats;
  } catch {
    return null;
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function toEventDetail(dto: EventDto, completed: boolean): EventDetail {
  const start = new Date(dto.startDate);
  return {
    category: dto.category ?? 'Event',
    completed,
    title: dto.title,
    day: String(start.getUTCDate()).padStart(2, '0'),
    mon: MONTHS[start.getUTCMonth()],
    date: start.toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }),
    excerpt: dto.excerpt ?? dto.description ?? '',
    imageUrl: dto.thumbnailUrl,
    location: dto.venue || 'Location TBA',
  };
}

// Full listing for the /events explorer: upcoming (soonest first), then past
// (most recent first) — matching the page's default "All events" ordering.
export async function getAllEvents(): Promise<EventDetail[]> {
  try {
    const [upcomingRes, pastRes] = await Promise.all([
      fetch(`${API_URL}/events/upcoming`, { next: { revalidate: REVALIDATE_SECONDS } }),
      fetch(`${API_URL}/events/past`, { next: { revalidate: REVALIDATE_SECONDS } }),
    ]);
    if (!upcomingRes.ok || !pastRes.ok) return [];
    const upcoming: EventDto[] = await upcomingRes.json();
    const past: EventDto[] = await pastRes.json();
    return [
      ...upcoming.map((e) => toEventDetail(e, false)),
      ...past.map((e) => toEventDetail(e, true)),
    ];
  } catch {
    return [];
  }
}

interface BlogPostDto {
  slug: string;
  title: string;
  excerpt: string | null;
  content: unknown[];
  coverImage: string | null;
  coverThumb: string | null;
  tag: string | null;
  author: string | null;
  readMins: number | null;
  featured: boolean;
  publishedAt: string | null;
}

function toPublicBlogPost(dto: BlogPostDto): PublicBlogPost {
  return {
    slug: dto.slug,
    title: dto.title,
    excerpt: dto.excerpt ?? '',
    content: dto.content,
    coverUrl: dto.coverImage,
    coverThumbUrl: dto.coverThumb ?? dto.coverImage,
    tag: dto.tag ?? 'Blog',
    author: dto.author ?? 'Editorial',
    readMins: dto.readMins ?? 1,
    featured: dto.featured,
    date: dto.publishedAt
      ? new Date(dto.publishedAt).toLocaleDateString('en-US', {
          month: 'long',
          day: 'numeric',
          year: 'numeric',
          timeZone: 'UTC',
        })
      : '',
  };
}

export async function getBlogPosts(): Promise<PublicBlogPost[]> {
  try {
    const res = await fetch(`${API_URL}/blog/published`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return [];
    const data: BlogPostDto[] = await res.json();
    return data.map(toPublicBlogPost);
  } catch {
    return [];
  }
}

export async function getBlogPost(slug: string): Promise<PublicBlogPost | null> {
  try {
    const res = await fetch(
      `${API_URL}/blog/published/${encodeURIComponent(slug)}`,
      { next: { revalidate: REVALIDATE_SECONDS } },
    );
    if (!res.ok) return null;
    return toPublicBlogPost((await res.json()) as BlogPostDto);
  } catch {
    return null;
  }
}

interface OpportunityDto {
  title: string;
  category: 'SCHOLARSHIP' | 'INTERNSHIP' | 'GRADUATE' | 'GRANT';
  org: string | null;
  description: string;
  deadline: string | null;
  link: string | null;
}

const OPPORTUNITY_CATEGORY_LABELS: Record<
  OpportunityDto['category'],
  Opportunity['category']
> = {
  SCHOLARSHIP: 'Scholarship',
  INTERNSHIP: 'Internship',
  GRADUATE: 'Graduate',
  GRANT: 'Grant',
};

export async function getOpportunities(): Promise<Opportunity[]> {
  try {
    const res = await fetch(`${API_URL}/opportunities/published`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return [];
    const data: OpportunityDto[] = await res.json();
    return data.map((o) => ({
      category: OPPORTUNITY_CATEGORY_LABELS[o.category],
      title: o.title,
      org: o.org ?? undefined,
      blurb: o.description,
      deadline: o.deadline
        ? new Date(o.deadline).toLocaleDateString('en-US', {
            month: 'short',
            day: '2-digit',
            year: 'numeric',
            timeZone: 'UTC',
          })
        : undefined,
      link: o.link ?? undefined,
    }));
  } catch {
    return [];
  }
}

interface SpotlightDto {
  type: 'PATRON' | 'PERSONALITY';
  name: string;
  title: string;
  body: string;
  message: string | null;
  photoUrl: string | null;
}

const SPOTLIGHT_BADGES: Record<SpotlightDto['type'], string> = {
  PATRON: 'Patron',
  PERSONALITY: 'Personality of the Week',
};

export async function getSpotlights(): Promise<{
  patron: Spotlight | null;
  personality: Spotlight | null;
}> {
  try {
    const res = await fetch(`${API_URL}/spotlights/published`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return { patron: null, personality: null };
    const data: SpotlightDto[] = await res.json();
    const toParagraphs = (text: string): string[] =>
      text
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean);
    const toSpotlight = (dto: SpotlightDto): Spotlight => ({
      badge: SPOTLIGHT_BADGES[dto.type],
      name: dto.name,
      title: dto.title,
      paragraphs: toParagraphs(dto.body),
      messageParagraphs: dto.message ? toParagraphs(dto.message) : undefined,
      photoUrl: dto.photoUrl,
    });
    return {
      patron: data.filter((d) => d.type === 'PATRON').map(toSpotlight)[0] ?? null,
      personality:
        data.filter((d) => d.type === 'PERSONALITY').map(toSpotlight)[0] ?? null,
    };
  } catch {
    return { patron: null, personality: null };
  }
}

interface GalleryItemDto {
  caption: string;
  imageUrl: string;
  thumbnailUrl?: string | null;
}

// Drive-backed photos come back as paths relative to the API base
// (/gallery/drive/<fileId>); resolve them against the browser-facing base
// (the same-origin /api rewrite in dev, the real backend URL in prod) and
// optionally request a resized variant via ?sz=.
const BROWSER_API_BASE = process.env.NEXT_PUBLIC_BACKEND_API_URL || '/api';

function resolvePhotoUrl(url: string, size?: number): string;
function resolvePhotoUrl(url: string | null, size?: number): string | null;
function resolvePhotoUrl(url: string | null, size?: number) {
  if (!url || !url.startsWith('/')) return url;
  return `${BROWSER_API_BASE}${url}${size ? `?sz=w${size}` : ''}`;
}

export async function getGalleryItems(): Promise<GalleryItem[]> {
  try {
    const res = await fetch(`${API_URL}/gallery`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return [];
    const data: GalleryItemDto[] = await res.json();
    return data.map((g, i) => ({
      caption: g.caption,
      // Homepage tiles are small — the AVIF thumbnail beats the original.
      imageUrl: g.thumbnailUrl ?? resolvePhotoUrl(g.imageUrl, 800),
      hue: [20, 85, 150][i % 3],
    }));
  } catch {
    return [];
  }
}

interface GalleryCollectionSummaryDto {
  title: string;
  slug: string;
  category: string | null;
  eventDate: string | null;
  coverImageUrl: string | null;
  photoCount: number;
}

interface GalleryCollectionDetailDto extends GalleryCollectionSummaryDto {
  items: GalleryItemDto[];
}

function toAlbum(dto: GalleryCollectionSummaryDto): PublicGalleryCollection {
  const date = dto.eventDate ? new Date(dto.eventDate) : null;
  return {
    title: dto.title,
    slug: dto.slug,
    category: (dto.category as PublicGalleryCollection['category']) ?? 'Events',
    eventDate: date
      ? date.toLocaleDateString('en-US', {
          month: 'long',
          day: 'numeric',
          year: 'numeric',
          timeZone: 'UTC',
        })
      : null,
    shortDate: date
      ? date.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
      : '',
    coverImageUrl: resolvePhotoUrl(dto.coverImageUrl, 1200) ?? '',
    photoCount: dto.photoCount,
    photos: [],
  };
}

export async function getGalleryCollections(): Promise<PublicGalleryCollection[]> {
  try {
    const res = await fetch(`${API_URL}/gallery/collections`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return [];
    const data: GalleryCollectionSummaryDto[] = await res.json();
    return data.map(toAlbum);
  } catch {
    return [];
  }
}

export async function getGalleryCollection(
  slug: string,
): Promise<PublicGalleryCollection | null> {
  try {
    const res = await fetch(
      `${API_URL}/gallery/collections/${encodeURIComponent(slug)}`,
      { next: { revalidate: REVALIDATE_SECONDS } },
    );
    if (!res.ok) return null;
    const data: GalleryCollectionDetailDto = await res.json();
    return {
      ...toAlbum(data),
      coverImageUrl: resolvePhotoUrl(data.coverImageUrl, 2000) ?? '',
      photoCount: data.items.length,
      photos: data.items.map((i) => ({
        caption: i.caption,
        imageUrl: resolvePhotoUrl(i.imageUrl),
        thumbnailUrl: i.thumbnailUrl ?? undefined,
      })),
    };
  } catch {
    return null;
  }
}

export interface ExecutiveYear {
  name: string;
  isActive: boolean;
}

export async function getExecutiveYears(): Promise<ExecutiveYear[]> {
  try {
    const res = await fetch(`${API_URL}/executives/years`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return [];
    return await res.json();
  } catch {
    return [];
  }
}

export async function getExecutivesByYear(
  year: string,
): Promise<ArchivedExecutive[]> {
  try {
    const res = await fetch(
      `${API_URL}/executives?year=${encodeURIComponent(year)}`,
      { next: { revalidate: REVALIDATE_SECONDS } },
    );
    if (!res.ok) return [];
    const data: ExecutiveDto[] = await res.json();
    return data.map((e) => ({
      name: `${e.member.firstName} ${e.member.otherNames} ${e.member.lastName}`.trim(),
      role: e.position.title,
      photoUrl: getMemberPhotoUrl(e.member),
      program: e.member.programme ?? undefined,
      linkedinUrl: e.linkedinUrl ?? undefined,
      xUrl: e.xUrl ?? undefined,
    }));
  } catch {
    return [];
  }
}
