import sharp from 'sharp';
import { StorageService } from './storage.service';

describe('StorageService.uploadImageWithThumbnail', () => {
  let service: StorageService;
  let uploadBuffer: jest.SpyInstance;

  beforeEach(() => {
    service = new StorageService();
    uploadBuffer = jest
      .spyOn(service, 'uploadBuffer')
      .mockImplementation((_buf, _type, name, folder) =>
        Promise.resolve(`https://storage.googleapis.com/b/${folder}/${name}`),
      );
  });

  const testImage = () =>
    sharp({
      create: {
        width: 1200,
        height: 800,
        channels: 3,
        background: { r: 12, g: 34, b: 56 },
      },
    })
      .png()
      .toBuffer();

  it('uploads the original plus a downscaled AVIF thumbnail', async () => {
    const result = await service.uploadImageWithThumbnail(
      await testImage(),
      'image/png',
      'party.png',
      'gallery',
    );

    expect(result.imageUrl).toContain('/gallery/party.png');
    expect(result.thumbnailUrl).toContain('/gallery/thumbs/party.avif');
    expect(uploadBuffer).toHaveBeenCalledTimes(2);
    const [thumbBuf, thumbType] = uploadBuffer.mock.calls[1] as [
      Buffer,
      string,
    ];
    expect(thumbType).toBe('image/avif');
    const meta = await sharp(thumbBuf).metadata();
    expect(meta.format).toBe('heif'); // sharp reports AVIF as heif container
    expect(meta.width).toBe(640);
  });

  it('skips the thumbnail for GIFs (animation would be lost)', async () => {
    const gif = await sharp({
      create: {
        width: 20,
        height: 20,
        channels: 3,
        background: { r: 1, g: 2, b: 3 },
      },
    })
      .gif()
      .toBuffer();

    const result = await service.uploadImageWithThumbnail(
      gif,
      'image/gif',
      'anim.gif',
      'gallery',
    );
    expect(result.thumbnailUrl).toBeNull();
    expect(uploadBuffer).toHaveBeenCalledTimes(1);
  });

  it('uploadOptimizedImage stores a single resized AVIF (no original)', async () => {
    const url = await service.uploadOptimizedImage(
      await testImage(),
      'image/png',
      'hero.png',
      'hero-images',
      2000,
      60,
    );

    expect(url).toContain('/hero-images/thumbs/hero.avif');
    expect(uploadBuffer).toHaveBeenCalledTimes(1);
    const [buf, type] = uploadBuffer.mock.calls[0] as [Buffer, string];
    expect(type).toBe('image/avif');
    const meta = await sharp(buf).metadata();
    // Source is 1200px wide — never upscaled past the original.
    expect(meta.width).toBe(1200);
  });

  it('uploadOptimizedImage falls back to the original for GIFs and bad bytes', async () => {
    const gifUrl = await service.uploadOptimizedImage(
      Buffer.from('gif-bytes'),
      'image/gif',
      'anim.gif',
      'hero-images',
      2000,
    );
    expect(gifUrl).toContain('/hero-images/anim.gif');

    const brokenUrl = await service.uploadOptimizedImage(
      Buffer.from('not an image'),
      'image/png',
      'broken.png',
      'hero-images',
      2000,
    );
    expect(brokenUrl).toContain('/hero-images/broken.png');
  });

  it('still returns the original when thumbnail generation fails', async () => {
    const result = await service.uploadImageWithThumbnail(
      Buffer.from('not an image'),
      'image/png',
      'broken.png',
      'gallery',
    );
    expect(result.imageUrl).toContain('/gallery/broken.png');
    expect(result.thumbnailUrl).toBeNull();
  });
});
