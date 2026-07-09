import { BadRequestException } from '@nestjs/common';
import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';

const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
];
const ALLOWED_IMAGE_EXTENSIONS = /\.(jpe?g|png|gif|webp)$/i;

// Shared by every image-upload endpoint (member photos, homepage hero image).
// No explicit `storage` here — Multer defaults to memoryStorage(), which
// populates file.buffer. StorageService.uploadFile() reads that buffer to
// stream straight to GCS; diskStorage would leave buffer undefined and break
// the upload.
export const imageUploadOptions: MulterOptions = {
  fileFilter: (req, file, cb) => {
    if (
      !ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype) ||
      !ALLOWED_IMAGE_EXTENSIONS.test(file.originalname)
    ) {
      return cb(
        new BadRequestException(
          'Invalid file format. Only JPEG, PNG, GIF, or WEBP images are allowed.',
        ),
        false,
      );
    }
    cb(null, true);
  },
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
  },
};
