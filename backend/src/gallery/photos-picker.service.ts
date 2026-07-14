import { Injectable, Logger } from '@nestjs/common';

const PHOTOS_PICKER_API = 'https://photospicker.googleapis.com/v1';

// Keep imports bounded — a synchronous download/upload of 500 photos is
// already generous for one admin request (Google's own default cap is 2000).
const MAX_ITEM_COUNT = 500;

export interface PickingSession {
  id: string;
  pickerUri: string;
  mediaItemsSet?: boolean;
  expireTime?: string;
  pollingConfig?: {
    pollInterval?: string; // Duration, e.g. "5s"
    timeoutIn?: string;
  };
}

export interface PickedMediaItem {
  id: string;
  createTime?: string;
  type?: 'TYPE_UNSPECIFIED' | 'PHOTO' | 'VIDEO';
  mediaFile?: {
    baseUrl?: string;
    mimeType?: string;
    filename?: string;
  };
}

/** Photos Picker API error with the upstream HTTP status attached. */
export class PhotosPickerApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Parses a protobuf Duration string ("5s", "1.5s") into milliseconds. */
export function durationToMs(duration: string | undefined): number | null {
  if (!duration) return null;
  const match = /^(\d+(?:\.\d+)?)s$/.exec(duration.trim());
  return match ? Math.round(Number(match[1]) * 1000) : null;
}

/**
 * Thin client for Google's Photos Picker API (photospicker.googleapis.com).
 * Sessions are ephemeral by design: the admin picks photos in Google's
 * hosted UI, the gallery downloads the picked bytes once into GCS, and the
 * session (and its credential) is thrown away — nothing Photos-related is
 * persisted.
 */
@Injectable()
export class PhotosPickerService {
  private readonly logger = new Logger(PhotosPickerService.name);

  private async request(
    accessToken: string,
    method: string,
    path: string,
    body?: unknown,
  ): Promise<Response> {
    const res = await fetch(`${PHOTOS_PICKER_API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new PhotosPickerApiError(
        res.status,
        `Photos Picker API ${res.status} on ${method} ${path}: ${detail.slice(0, 300)}`,
      );
    }
    return res;
  }

  async createSession(accessToken: string): Promise<PickingSession> {
    const res = await this.request(accessToken, 'POST', '/sessions', {
      // int64 fields travel as strings in JSON.
      pickingConfig: { maxItemCount: String(MAX_ITEM_COUNT) },
    });
    return (await res.json()) as PickingSession;
  }

  async getSession(
    accessToken: string,
    sessionId: string,
  ): Promise<PickingSession> {
    const res = await this.request(
      accessToken,
      'GET',
      `/sessions/${encodeURIComponent(sessionId)}`,
    );
    return (await res.json()) as PickingSession;
  }

  async deleteSession(accessToken: string, sessionId: string): Promise<void> {
    await this.request(
      accessToken,
      'DELETE',
      `/sessions/${encodeURIComponent(sessionId)}`,
    ).catch((err: unknown) =>
      this.logger.warn(`Picker session cleanup failed: ${String(err)}`),
    );
  }

  /** Every picked media item, paged through to the end. */
  async listMediaItems(
    accessToken: string,
    sessionId: string,
  ): Promise<PickedMediaItem[]> {
    const items: PickedMediaItem[] = [];
    let pageToken: string | undefined;
    do {
      const params = new URLSearchParams({
        sessionId,
        pageSize: '100',
        ...(pageToken ? { pageToken } : {}),
      });
      const res = await this.request(
        accessToken,
        'GET',
        `/mediaItems?${params.toString()}`,
      );
      const page = (await res.json()) as {
        mediaItems?: PickedMediaItem[];
        nextPageToken?: string;
      };
      items.push(...(page.mediaItems ?? []));
      pageToken = page.nextPageToken;
    } while (pageToken);
    return items;
  }

  /**
   * Downloads a picked photo's bytes. baseUrls require the same Bearer
   * token that listed them. Sized parameters (`=wN-hN`) are used instead of
   * `=d` (original): Google serves a browser-friendly converted rendition,
   * which matters because iPhone HEIC originals can't be rendered by
   * browsers, and a bounded size keeps GCS storage sane.
   */
  async downloadImage(
    accessToken: string,
    baseUrl: string,
  ): Promise<{ buffer: Buffer; contentType: string | null }> {
    const res = await fetch(`${baseUrl}=w2048-h2048`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      throw new PhotosPickerApiError(
        res.status,
        `Photo download failed with ${res.status}`,
      );
    }
    return {
      buffer: Buffer.from(await res.arrayBuffer()),
      contentType: res.headers.get('content-type'),
    };
  }
}
