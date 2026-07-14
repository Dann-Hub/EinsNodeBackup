import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { Storage } from '@google-cloud/storage';
import { randomUUID } from 'crypto';
import { extname } from 'path';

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
}
