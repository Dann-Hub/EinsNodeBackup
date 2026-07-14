import { Injectable } from '@nestjs/common';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';

// Width of the converted rendition we import. Google's thumbnail pipeline
// serves browser-friendly JPEG/WebP for anything it can render (including
// HEIC originals, which browsers cannot display), so imports prefer it over
// the raw bytes.
const IMPORT_WIDTH = 2048;

export interface DriveFileMeta {
  id: string;
  name?: string;
  mimeType?: string;
  thumbnailLink?: string;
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

/**
 * One-time Drive photo imports under the drive.file scope. The admin picks
 * individual image files in Google's Picker (per-file grants are the only
 * thing drive.file reliably gives — folder grants don't expose children),
 * and this service pulls each picked file's bytes once so they can be
 * stored in GCS. Nothing Drive-related is persisted afterwards.
 */
@Injectable()
export class DriveImportService {
  async fetchFileMeta(
    accessToken: string,
    fileId: string,
  ): Promise<DriveFileMeta> {
    const url = `${DRIVE_API}/files/${fileId}?fields=id,name,mimeType,thumbnailLink&supportsAllDrives=true`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new DriveApiError(
        res.status,
        `Drive API ${res.status} on files/${fileId}: ${body.slice(0, 300)}`,
      );
    }
    return (await res.json()) as DriveFileMeta;
  }

  /**
   * Downloads a picked image's bytes. Prefers the sized thumbnail rendition
   * (already converted for the web — HEIC originals would be unrenderable),
   * falling back to the original bytes when no thumbnail exists.
   */
  async downloadImage(
    accessToken: string,
    file: DriveFileMeta,
  ): Promise<{ buffer: Buffer; contentType: string | null }> {
    if (file.thumbnailLink) {
      const sized = file.thumbnailLink.replace(/=s\d+.*$/, `=w${IMPORT_WIDTH}`);
      const res = await fetch(sized);
      if (res.ok) {
        return {
          buffer: Buffer.from(await res.arrayBuffer()),
          contentType: res.headers.get('content-type'),
        };
      }
    }
    const res = await fetch(
      `${DRIVE_API}/files/${file.id}?alt=media&supportsAllDrives=true`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!res.ok) {
      throw new DriveApiError(
        res.status,
        `Drive media download failed with ${res.status} for ${file.id}`,
      );
    }
    return {
      buffer: Buffer.from(await res.arrayBuffer()),
      contentType: res.headers.get('content-type'),
    };
  }
}
