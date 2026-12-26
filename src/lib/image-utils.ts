export interface CompressedImage {
  data: string;
  mimeType: string;
  previewUrl: string;
}

/**
 * Downscales high-resolution camera photos (e.g. Samsung S24 Ultra 12-200MP)
 * client-side before sending to /api/chat so phone RAM and upload payload stay minimal.
 */
export async function compressImageFile(file: File, maxDimension = 1024): Promise<CompressedImage> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Nie udało się odczytać zdjęcia.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Nieprawidłowy plik obrazu.'));
    el.src = dataUrl;
  });

  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Brak wsparcia przetwarzania obrazu w przeglądarce.');
  }
  ctx.drawImage(img, 0, 0, width, height);

  const mimeType = 'image/jpeg';
  const compressedUrl = canvas.toDataURL(mimeType, 0.82);
  const base64 = compressedUrl.split(',')[1] ?? '';

  return {
    data: base64,
    mimeType,
    previewUrl: compressedUrl,
  };
}
