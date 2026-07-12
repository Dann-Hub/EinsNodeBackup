import type { Announcement } from '@/components/AnnouncementsGrid';
import type { EventItem } from '@/components/EventsGrid';
import { getMemberPhotoUrl } from '@/utils/memberPhoto';

// These helpers fetch on the server, where a relative /api base (used by the
// browser via the same-origin rewrite proxy) is not a valid fetch URL — talk
// to the backend directly instead.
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
  venue: string | null;
  thumbnailUrl: string | null;
  startDate: string;
}

interface ExecutiveDto {
  id: string;
  member: {
    firstName: string;
    lastName: string;
    photoUrl: string | null;
    referenceNumber: string | null;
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
      name: `${e.member.firstName} ${e.member.lastName}`.trim(),
      role: e.position.title,
      photoUrl: getMemberPhotoUrl(e.member),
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
