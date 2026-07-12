import { Injectable, Logger } from '@nestjs/common';
import { GoogleAuth } from 'google-auth-library';
import { GoogleOauthService } from '../google-oauth/google-oauth.service';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const LIST_CACHE_TTL_MS = 5 * 60 * 1000;

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  thumbnailLink?: string;
}

export interface DriveFolder {
  id: string;
  name: string;
  mimeType: string;
}

/** Drive API error with the upstream HTTP status attached. */
export class DriveApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

// Read-only Google Drive client for the gallery. Prefers the Google account
// an admin connected via the OAuth consent flow (GoogleOauthService) so its
// folders work without any sharing step; silently falls back to the ambient
// service-account credential chain (attached SA on Cloud Run,
// GOOGLE_APPLICATION_CREDENTIALS / gcloud ADC locally) when nothing is
// connected. The service account is an implementation detail — it is never
// surfaced to admins.
@Injectable()
export class DriveService {
  private readonly logger = new Logger(DriveService.name);
  private readonly auth = new GoogleAuth({
    scopes: ['https://www.googleapis.com/auth/drive.readonly'],
    // Optional override so local dev can point at a dedicated key file
    // without touching the ADC used for everything else.
    keyFile: process.env.GOOGLE_DRIVE_KEY_FILE || undefined,
  });

  // When the OAuth path fails (nothing connected / refresh broken), skip
  // re-checking it for a minute so public photo streaming doesn't pay a
  // DB or token-endpoint round-trip per file. connectionEpoch tracking
  // busts this (and the listings cache) the moment an admin connects or
  // disconnects an account on this instance.
  private oauthUnavailableUntil = 0;
  private seenConnectionEpoch = -1;

  private readonly listCache = new Map<
    string,
    { at: number; files: DriveFile[] }
  >();

  constructor(private readonly googleOauth: GoogleOauthService) {}

  private async authHeaders(): Promise<HeadersInit> {
    if (this.seenConnectionEpoch !== this.googleOauth.connectionEpoch) {
      this.seenConnectionEpoch = this.googleOauth.connectionEpoch;
      this.oauthUnavailableUntil = 0;
      this.listCache.clear();
    }
    if (Date.now() >= this.oauthUnavailableUntil) {
      try {
        const token = await this.googleOauth.getAccessToken();
        return { Authorization: `Bearer ${token}` };
      } catch {
        this.oauthUnavailableUntil = Date.now() + 60_000;
      }
    }
    const client = await this.auth.getClient();
    return await client.getRequestHeaders();
  }

  /** Accepts a Drive folder URL (any common shape) or a bare folder ID. */
  extractFolderId(input: string): string | null {
    const trimmed = input.trim();
    const fromPath = /\/folders\/([\w-]+)/.exec(trimmed);
    if (fromPath) return fromPath[1];
    try {
      const url = new URL(trimmed);
      const fromQuery = url.searchParams.get('id');
      if (fromQuery && /^[\w-]{10,}$/.test(fromQuery)) return fromQuery;
      return null;
    } catch {
      // Not a URL — treat as a bare ID.
      return /^[\w-]{10,}$/.test(trimmed) ? trimmed : null;
    }
  }

  private async request(path: string, params: Record<string, string>) {
    const headers = await this.authHeaders();
    const url = new URL(`${DRIVE_API}${path}`);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    const res = await fetch(url, { headers });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new DriveApiError(
        res.status,
        `Drive API ${res.status} on ${path}: ${body.slice(0, 300)}`,
      );
    }
    return res;
  }

  /** files.get — throws DriveApiError(404/403) when unreachable. */
  async getFolder(folderId: string): Promise<DriveFolder> {
    const res = await this.request(`/files/${folderId}`, {
      fields: 'id,name,mimeType',
      supportsAllDrives: 'true',
    });
    return (await res.json()) as DriveFolder;
  }

  /** All images directly inside the folder, in natural filename order. */
  async listImages(folderId: string, fresh = false): Promise<DriveFile[]> {
    const cached = this.listCache.get(folderId);
    if (!fresh && cached && Date.now() - cached.at < LIST_CACHE_TTL_MS) {
      return cached.files;
    }

    const files: DriveFile[] = [];
    let pageToken: string | undefined;
    do {
      const res = await this.request('/files', {
        q: `'${folderId}' in parents and trashed = false and mimeType contains 'image/'`,
        fields: 'nextPageToken,files(id,name,mimeType,thumbnailLink)',
        orderBy: 'name_natural',
        pageSize: '1000',
        supportsAllDrives: 'true',
        includeItemsFromAllDrives: 'true',
        ...(pageToken ? { pageToken } : {}),
      });
      const page = (await res.json()) as {
        nextPageToken?: string;
        files?: DriveFile[];
      };
      files.push(...(page.files ?? []));
      pageToken = page.nextPageToken;
    } while (pageToken);

    this.listCache.set(folderId, { at: Date.now(), files });
    return files;
  }

  /** Like listImages but never throws — public pages degrade to empty. */
  async listImagesSafe(folderId: string): Promise<DriveFile[]> {
    try {
      return await this.listImages(folderId);
    } catch (err) {
      this.logger.error(
        `Drive listing failed for folder ${folderId}: ${String(err)}`,
      );
      // Serve the last good listing if we have one, even if stale.
      return this.listCache.get(folderId)?.files ?? [];
    }
  }

  /** Streams the original file bytes (alt=media). */
  async fetchFileMedia(fileId: string): Promise<Response> {
    const headers = await this.authHeaders();
    const url = `${DRIVE_API}/files/${fileId}?alt=media&supportsAllDrives=true`;
    const res = await fetch(url, { headers });
    if (!res.ok || !res.body) {
      throw new DriveApiError(res.status, `Drive media fetch ${res.status}`);
    }
    return res;
  }

  /**
   * Fetches a resized thumbnail via the file's signed thumbnailLink
   * (rewriting the size suffix). Returns null when unavailable so the
   * caller can fall back to the original bytes.
   */
  async fetchThumbnail(
    file: DriveFile,
    width: number,
  ): Promise<Response | null> {
    if (!file.thumbnailLink) return null;
    const sized = file.thumbnailLink.replace(/=s\d+.*$/, `=w${width}`);
    const res = await fetch(sized).catch(() => null);
    if (!res?.ok || !res.body) return null;
    return res;
  }

  /** Drops the cached listing (after link/unlink so changes show at once). */
  invalidate(folderId: string) {
    this.listCache.delete(folderId);
  }
}
