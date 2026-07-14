import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { Storage } from '@google-cloud/storage';
import { randomUUID } from 'crypto';
import { extname } from 'path';
import sharp from 'sharp';

// Grid/card thumbnail rendition: wide enough for a 2x ~320px card, small
// enough that a 600-photo grid stays cheap. AVIF beats WebP/JPEG at this
// quality point and every current browser renders it.
const THUMBNAIL_WIDTH = 640;
const THUMBNAIL_QUALITY = 50;

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly storage: Storage;
  private readonly bucketName = process.env.GCS_BUCKET_NAME ?? '';

  constructor() {
    if (!this.bucketName) {
      this.logger.warn(
        'GCS_BUCKET_NAME is not set - uploads to Google Cloud Storage will fail.',
      );
    }

    // On Cloud Run this picks up the credentials of the service's attached
    // service account automatically. Locally, either set
    // GOOGLE_APPLICATION_CREDENTIALS to a service account key file or run
    // `gcloud auth application-default login`.
    this.storage = new Storage();
  }

  async uploadFile(file: Express.Multer.File, folder: string): Promise<string> {
    return this.uploadBuffer(
      file.buffer,
      file.mimetype,
      file.originalname,
      folder,
    );
  }

  /** Same GCS write as uploadFile, for bytes that never were a Multer file. */
  async uploadBuffer(
    buffer: Buffer,
    contentType: string,
    originalName: string,
    folder: string,
  ): Promise<string> {
    if (!this.bucketName) {
      throw new InternalServerErrorException(
        'File storage is not configured (missing GCS_BUCKET_NAME).',
      );
    }

    const destination = `${folder}/${randomUUID()}${extname(originalName)}`;
    const bucket = this.storage.bucket(this.bucketName);

    try {
      await bucket.file(destination).save(buffer, {
        contentType,
        resumable: false,
      });
    } catch (error) {
      this.logger.error(
        `GCS upload failed for ${destination}`,
        error instanceof Error ? error.stack : String(error),
      );
      throw new InternalServerErrorException(
        'Failed to upload file to storage.',
      );
    }

    this.logger.log(`Uploaded file to GCS: ${destination}`);

    return `https://storage.googleapis.com/${this.bucketName}/${destination}`;
  }

  /**
   * Uploads a single web-optimized AVIF rendition instead of the original
   * bytes — for display-only images (hero carousel, spotlight portraits)
   * where nothing ever needs the full original back. GIFs and conversion
   * failures fall back to uploading the original unchanged, so the
   * returned URL is always usable.
   */
  async uploadOptimizedImage(
    buffer: Buffer,
    contentType: string,
    originalName: string,
    folder: string,
    width: number,
    quality = THUMBNAIL_QUALITY,
  ): Promise<string> {
    if (contentType !== 'image/gif') {
      try {
        const optimized = await sharp(buffer)
          .rotate() // bake in the EXIF orientation before it is stripped
          .resize({ width, withoutEnlargement: true })
          .avif({ quality })
          .toBuffer();
        return await this.uploadBuffer(
          optimized,
          'image/avif',
          `${originalName.replace(/\.[^.]+$/, '')}.avif`,
          // Renditions live under <folder>/thumbs/, like gallery thumbnails.
          `${folder}/thumbs`,
        );
      } catch (error) {
        this.logger.warn(
          `Image optimization failed for ${originalName}, storing the original: ${String(error)}`,
        );
      }
    }
    return this.uploadBuffer(buffer, contentType, originalName, folder);
  }

  /**
   * uploadBuffer plus a small AVIF thumbnail rendition for grid views.
   * The thumbnail is best-effort: on generation failure the original still
   * uploads and thumbnailUrl comes back null (readers fall back to the
   * original). Animated GIFs skip the thumbnail — a static AVIF frame
   * would kill the animation in grids.
   */
  async uploadImageWithThumbnail(
    buffer: Buffer,
    contentType: string,
    originalName: string,
    folder: string,
  ): Promise<{ imageUrl: string; thumbnailUrl: string | null }> {
    const imageUrl = await this.uploadBuffer(
      buffer,
      contentType,
      originalName,
      folder,
    );

    if (contentType === 'image/gif') {
      return { imageUrl, thumbnailUrl: null };
    }

    try {
      const thumb = await sharp(buffer)
        .rotate() // bake in the EXIF orientation before it is stripped
        .resize({ width: THUMBNAIL_WIDTH, withoutEnlargement: true })
        .avif({ quality: THUMBNAIL_QUALITY })
        .toBuffer();
      const baseName = originalName.replace(/\.[^.]+$/, '');
      const thumbnailUrl = await this.uploadBuffer(
        thumb,
        'image/avif',
        `${baseName}.avif`,
        `${folder}/thumbs`,
      );
      return { imageUrl, thumbnailUrl };
    } catch (error) {
      this.logger.warn(
        `Thumbnail generation failed for ${originalName}: ${String(error)}`,
      );
      return { imageUrl, thumbnailUrl: null };
    }
  }
}
