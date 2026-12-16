import { SETUP_CONFIG } from '../config/setup';

const MAX_DIMENSION = 1000;

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      blob => (blob ? resolve(blob) : reject(new Error('Canvas toBlob failed'))),
      mimeType,
      quality
    );
  });
}

async function compressFromSrc(src: string, mimeType: string): Promise<Blob> {
  const img = await loadImg(src);
  let { width, height } = img;

  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    const scale = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');
  ctx.drawImage(img, 0, 0, width, height);

  const outputType = mimeType === 'image/png' ? 'image/png' : mimeType === 'image/webp' ? 'image/webp' : 'image/jpeg';
  const quality = outputType === 'image/jpeg' ? 0.92 : undefined;
  return canvasToBlob(canvas, outputType, quality);
}

export function shouldCompress(sizeBytes: number): boolean {
  return sizeBytes > SETUP_CONFIG.image_compression_size * 1024 * 1024;
}

export async function compressImageFile(file: File): Promise<File> {
  if (!shouldCompress(file.size)) return file;

  const objectUrl = URL.createObjectURL(file);
  try {
    const blob = await compressFromSrc(objectUrl, file.type);
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const outputType = blob.type;
    const newExt = outputType === 'image/png' ? 'png' : outputType === 'image/webp' ? 'webp' : 'jpg';
    const baseName = file.name.replace(/\.[^.]+$/, '');
    const finalExt = ext === 'heic' ? newExt : ext || newExt;
    return new File([blob], `${baseName}.${finalExt}`, { type: outputType });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressImageDataUrl(dataUrl: string, mimeType: string): Promise<string> {
  const sizeBytes = Math.ceil((dataUrl.length - dataUrl.indexOf(',') - 1) * 0.75);
  if (!shouldCompress(sizeBytes)) return dataUrl;

  const blob = await compressFromSrc(dataUrl, mimeType);
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function isCompressEnabled(): Promise<boolean> {
  const { storage } = await import('./storage');
  const val = await storage.settings.get('compressBigImages');
  return val !== 'false';
}

export async function setCompressEnabled(enabled: boolean): Promise<void> {
  const { storage } = await import('./storage');
  await storage.settings.set('compressBigImages', enabled ? 'true' : 'false');
  window.dispatchEvent(new CustomEvent('compressBigImagesChanged'));
}
