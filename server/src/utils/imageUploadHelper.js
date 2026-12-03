const fs = require('fs/promises');
const ApiError = require('./ApiError');

const ALLOWED_AVATAR_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
]);

/**
 * Convert a multer-uploaded image file to a persistent Base64 data URI
 * and remove the temporary file on disk (safe for serverless environments).
 *
 * @param {import('express').Request['file']} file
 * @returns {Promise<string>}
 */
async function toAvatarDataUri(file) {
  if (!file) {
    throw new ApiError(400, 'No image file uploaded.');
  }

  const mimeType = String(file.mimetype || '').toLowerCase();
  if (!ALLOWED_AVATAR_MIME_TYPES.has(mimeType)) {
    if (file.path) {
      await fs.unlink(file.path).catch(() => {});
    }
    throw new ApiError(400, 'Invalid image format. Please upload a PNG or JPG image.');
  }

  try {
    const buffer = await fs.readFile(file.path);
    return `data:${mimeType};base64,${buffer.toString('base64')}`;
  } finally {
    if (file.path) {
      await fs.unlink(file.path).catch(() => {});
    }
  }
}

module.exports = {
  toAvatarDataUri,
};
