const fs = require('fs');
const path = require('path');
const { v2: cloudinary } = require('cloudinary');
const env = require('./env');
const ApiError = require('../utils/ApiError');
const { matchesMagicBytes } = require('../middleware/upload');

const isCloudinaryConfigured = Boolean(
  env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET
);

if (isCloudinaryConfigured) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

async function uploadAsset(file, folder = 'vashisth-academy') {
  if (!file) return null;

  if (file.path && !matchesMagicBytes(file.path, file.mimetype)) {
    try {
      if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
    } catch {
      // ignore
    }
    throw new ApiError(400, 'Uploaded file content does not match its declared file type.');
  }

  if (isCloudinaryConfigured) {
    const resourceType = file.mimetype.startsWith('video/')
      ? 'video'
      : file.mimetype === 'application/pdf' || !file.mimetype.startsWith('image/')
        ? 'raw'
        : 'image';

    const result = await cloudinary.uploader.upload(file.path, {
      folder,
      resource_type: resourceType,
      use_filename: true,
      unique_filename: true,
    });

    if (fs.existsSync(file.path)) {
      fs.unlinkSync(file.path);
    }

    return {
      url: result.secure_url,
      publicId: result.public_id,
      storage: 'cloudinary',
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
    };
  }

  const filename = path.basename(file.path);
  return {
    url: `/uploads/${filename}`,
    publicId: filename,
    storage: 'local',
    originalName: file.originalname,
    mimeType: file.mimetype,
    size: file.size,
  };
}

module.exports = {
  cloudinary,
  isCloudinaryConfigured,
  uploadAsset,
};
