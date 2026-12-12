export interface ProcessedPhotoResult {
  ok: true;
  dataUrl: string;
  fileName: string;
}

export interface ProcessedPhotoError {
  ok: false;
  error: string;
}

const MAX_RAW_FILE_BYTES = 5 * 1024 * 1024;
const MAX_DIMENSION_PX = 640;

/**
 * Validates and compresses an uploaded hazard photograph into a lightweight
 * JPEG data URL suitable for LocalStorage persistence and Control Room review.
 */
export function processHazardPhotoFile(
  file: File,
): Promise<ProcessedPhotoResult | ProcessedPhotoError> {
  if (!file.type.startsWith('image/')) {
    return Promise.resolve({
      ok: false,
      error: 'Please choose an image file (JPG, PNG, or WebP).',
    });
  }

  if (file.size > MAX_RAW_FILE_BYTES) {
    return Promise.resolve({
      ok: false,
      error: 'Image must be smaller than 5 MB.',
    });
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => {
      resolve({ ok: false, error: 'Could not read the selected image file.' });
    };
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        resolve({ ok: false, error: 'Image file appears empty.' });
        return;
      }

      const img = new Image();
      img.onerror = () => {
        resolve({ ok: false, error: 'Unsupported or corrupted image file.' });
      };
      img.onload = () => {
        try {
          const scale = Math.min(
            1,
            MAX_DIMENSION_PX / Math.max(img.width, img.height, 1),
          );
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({ ok: true, dataUrl: rawUrl, fileName: file.name });
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL('image/jpeg', 0.72);
          resolve({ ok: true, dataUrl: compressed, fileName: file.name });
        } catch {
          resolve({ ok: true, dataUrl: rawUrl, fileName: file.name });
        }
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}
