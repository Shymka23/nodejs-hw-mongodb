import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import { randomUUID } from 'node:crypto';
import createHttpError from 'http-errors';

const tempDir = path.join(process.cwd(), 'temp');

const multerConfig = multer.diskStorage({
  destination: async (req, file, cb) => {
    try {
      await fs.mkdir(tempDir, { recursive: true });
      cb(null, tempDir);
    } catch (error) { cb(error); }
  },
  filename: (req, file, cb) => {
    const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif' }[file.mimetype];
    cb(null, `${randomUUID()}.${extension}`);
  },
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/gif'];

  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      createHttpError(
        400,
        'Invalid file type. Only JPEG, PNG and GIF are allowed.'
      )
    );
  }
};

export const upload = multer({
  storage: multerConfig,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
    files: 1, fields: 10, parts: 11, fieldSize: 16 * 1024,
  },
});

export const removeTemporaryUpload = async file => {
  if (!file?.path) return;
  try { await fs.unlink(file.path); } catch (error) {
    if (error.code !== 'ENOENT') console.error('Temporary image cleanup failed');
  }
};
