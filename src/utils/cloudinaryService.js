import { v2 as cloudinary } from 'cloudinary';
import { getEnvVar } from './getEnvVar.js';
import { removeTemporaryUpload } from '../middlewares/uploadMiddleware.js';

cloudinary.config({
  cloud_name: getEnvVar('CLOUDINARY_CLOUD_NAME'),
  api_key: getEnvVar('CLOUDINARY_API_KEY'),
  api_secret: getEnvVar('CLOUDINARY_API_SECRET'),
});

export const uploadImage = async file => {
  try {
    const result = await cloudinary.uploader.upload(file.path, {
      folder: 'contacts',
      transformation: [
        { width: 350, height: 350, crop: 'fill' },
        { quality: 'auto' },
        { fetch_format: 'auto' },
      ],
    });

    return result.secure_url;
  } finally {
    await removeTemporaryUpload(file);
  }
};
