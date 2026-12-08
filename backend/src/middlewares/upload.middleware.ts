import * as fs from 'node:fs';
import multer, { diskStorage, memoryStorage } from 'multer';
import { BadRequestException } from '../errors/http.error';
import {
  resolveSafeImageFilename,
  validateImageUploadFilter,
} from '../utils/upload-image.util';

export const uploadProductImages = multer({
  storage: diskStorage({
    destination: (_req, _file, callback) => {
      const uploadDir = './uploads/products';
      fs.mkdirSync(uploadDir, { recursive: true });
      callback(null, uploadDir);
    },
    filename: (_req, file, callback) => {
      callback(null, resolveSafeImageFilename(file));
    },
  }),
  fileFilter: validateImageUploadFilter,
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 10,
  },
}).any();

export const uploadAvatarImage = multer({
  storage: diskStorage({
    destination: (_req, _file, callback) => {
      const uploadDir = './uploads/avatars';
      fs.mkdirSync(uploadDir, { recursive: true });
      callback(null, uploadDir);
    },
    filename: (_req, file, callback) => {
      callback(null, resolveSafeImageFilename(file));
    },
  }),
  fileFilter: validateImageUploadFilter,
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1,
  },
}).any();

export const uploadStockExcelFile = multer({
  storage: memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    const lower = (file.originalname || '').toLowerCase();
    if (!lower.endsWith('.xlsx')) {
      callback(
        new BadRequestException('Chỉ hỗ trợ file Excel định dạng .xlsx'),
      );
      return;
    }
    callback(null, true);
  },
}).single('file');
