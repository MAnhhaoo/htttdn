import * as fs from 'node:fs';
import { extname } from 'node:path';
import { BadRequestException } from '../errors/http.error';

const MIME_TO_SAFE_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);

export function resolveSafeImageFilename(file: Express.Multer.File): string {
  const rawExt = extname(file.originalname || '').toLowerCase();
  const safeExt = ALLOWED_EXTENSIONS.has(rawExt)
    ? rawExt
    : (MIME_TO_SAFE_EXT[file.mimetype] ?? '.jpg');
  return `${Date.now()}-${Math.round(Math.random() * 1e9)}${safeExt}`;
}

export function validateImageUploadFilter(
  _req: unknown,
  file: Express.Multer.File,
  callback: (error: Error | null, acceptFile: boolean) => void,
) {
  const rawExt = extname(file.originalname || '').toLowerCase();
  if (
    !MIME_TO_SAFE_EXT[file.mimetype] ||
    (rawExt !== '' && !ALLOWED_EXTENSIONS.has(rawExt))
  ) {
    return callback(
      new BadRequestException(
        'Chỉ chấp nhận file ảnh định dạng JPEG, PNG, WEBP hoặc GIF',
      ),
      false,
    );
  }
  callback(null, true);
}

export function assertValidImageMagicBytes(filePath: string): void {
  let header: Buffer;
  try {
    const fd = fs.openSync(filePath, 'r');
    header = Buffer.alloc(12);
    fs.readSync(fd, header, 0, 12, 0);
    fs.closeSync(fd);
  } catch {
    throw new BadRequestException('Không thể kiểm tra tệp ảnh tải lên');
  }

  const isJpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  const isPng =
    header[0] === 0x89 &&
    header[1] === 0x50 &&
    header[2] === 0x4e &&
    header[3] === 0x47;
  const isGif =
    header[0] === 0x47 &&
    header[1] === 0x49 &&
    header[2] === 0x46 &&
    header[3] === 0x38;
  const isWebp =
    header.subarray(0, 4).toString('ascii') === 'RIFF' &&
    header.subarray(8, 12).toString('ascii') === 'WEBP';

  if (!isJpeg && !isPng && !isGif && !isWebp) {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // ignore unlink failure
    }
    throw new BadRequestException(
      'Nội dung tệp không phải ảnh hợp lệ (JPEG, PNG, WEBP, GIF)',
    );
  }
}
