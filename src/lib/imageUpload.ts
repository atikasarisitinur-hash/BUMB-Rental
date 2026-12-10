const ALLOWED_MIME = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
const MAX_FIRESTORE_DATA_URL_LENGTH = 750_000;

export async function readAndCompressImageFile(
  file: File,
  maxDimension = 1200
): Promise<string> {
  if (!ALLOWED_MIME.includes(file.type)) {
    throw new Error('Format file harus PNG, JPG, atau WEBP (SVG tidak diizinkan).');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Ukuran file gambar maksimal 5 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Gagal membaca file gambar.'));
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('File bukan gambar yang valid.'));
    image.src = rawDataUrl;
  });

  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;

  // Preserve crisp PNGs untouched if compact enough for Firestore
  if (
    file.type === 'image/png' &&
    width <= maxDimension &&
    height <= maxDimension &&
    rawDataUrl.length <= MAX_FIRESTORE_DATA_URL_LENGTH
  ) {
    return rawDataUrl;
  }

  let dim = maxDimension;
  for (let attempt = 0; attempt < 4; attempt++) {
    const scale = Math.min(1, dim / Math.max(width, height, 1));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      if (rawDataUrl.length <= MAX_FIRESTORE_DATA_URL_LENGTH) return rawDataUrl;
      throw new Error('Browser gagal memproses kompresi gambar.');
    }

    ctx.drawImage(img, 0, 0, targetW, targetH);

    if (file.type === 'image/png' && attempt === 0) {
      const pngUrl = canvas.toDataURL('image/png');
      if (pngUrl.length <= MAX_FIRESTORE_DATA_URL_LENGTH) return pngUrl;
    }

    for (const quality of [0.82, 0.68, 0.54]) {
      const jpegUrl = canvas.toDataURL('image/jpeg', quality);
      if (jpegUrl.length <= MAX_FIRESTORE_DATA_URL_LENGTH) {
        return jpegUrl;
      }
    }

    dim = Math.max(320, Math.round(dim * 0.72));
  }

  throw new Error('Hasil kompresi gambar masih terlalu besar. Pilih gambar lebih kecil.');
}
