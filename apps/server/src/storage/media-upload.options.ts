import { BadRequestException } from '@nestjs/common';
import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';

// The rich-text editor uploads more than just images — an inline block can be
// an image, video, audio clip, or PDF/file attachment. This mirrors what the
// editor's file picker accepts (see media-placeholder-node.tsx).
const ALLOWED_MEDIA_MIME_PREFIXES = ['image/', 'video/', 'audio/'];
const ALLOWED_MEDIA_MIME_TYPES = ['application/pdf'];

// As with imageUploadOptions, no explicit `storage` — Multer defaults to
// memoryStorage(), which populates file.buffer for StorageService.uploadFile()
// to stream straight to GCS.
export const mediaUploadOptions: MulterOptions = {
  fileFilter: (req, file, cb) => {
    const allowed =
      ALLOWED_MEDIA_MIME_PREFIXES.some((prefix) =>
        file.mimetype.startsWith(prefix),
      ) || ALLOWED_MEDIA_MIME_TYPES.includes(file.mimetype);

    if (!allowed) {
      return cb(
        new BadRequestException(
          'Invalid file format. Only images, video, audio, or PDF files are allowed.',
        ),
        false,
      );
    }
    cb(null, true);
  },
  limits: {
    // Generous enough for high-resolution images and short videos embedded in
    // a post while still bounding an abusive upload.
    fileSize: 100 * 1024 * 1024, // 100MB
  },
};
