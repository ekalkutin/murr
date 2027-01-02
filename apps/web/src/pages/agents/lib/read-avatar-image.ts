const SIZE = 256;
const QUALITY = 0.88;

/** Crops the center of an image and returns it in Base64. */
export const readAvatarImage = async (file: File): Promise<string> => {
  const source = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;

  const side = Math.min(source.width, source.height);
  const left = (source.width - side) / 2;
  const top = (source.height - side) / 2;
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, left, top, side, side, 0, 0, SIZE, SIZE);
  source.close();

  // Safari can't write WebP and returns PNG, the server accepts both.
  return canvas.toDataURL('image/webp', QUALITY).split(',')[1]!;
};
