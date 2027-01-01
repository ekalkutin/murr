import { drawArea, type Mark } from './screen-markup';
import type { Rect, Size } from './screen-selection';

const SEND_LIMIT = 1600;
const JPEG_QUALITY = 0.9;

/** Converts a selection on the screen to pixels of the picture. */
export const pictureArea = (
  picture: Size,
  selection: Rect,
  view: Size,
): Rect => {
  const scaleX = picture.width / view.width;
  const scaleY = picture.height / view.height;
  const x = Math.ceil(selection.x * scaleX);
  const y = Math.ceil(selection.y * scaleY);
  const right = Math.floor((selection.x + selection.width) * scaleX);
  const bottom = Math.floor((selection.y + selection.height) * scaleY);
  return {
    x,
    y,
    width: Math.max(1, right - x),
    height: Math.max(1, bottom - y),
  };
};

export const cropPicture = (
  picture: ImageBitmap,
  area: Rect,
  marks: Mark[],
) => {
  const full = document.createElement('canvas');
  drawArea(full, picture, area, marks);
  const scale = Math.min(1, SEND_LIMIT / Math.max(full.width, full.height));
  if (scale === 1) return full.toDataURL('image/jpeg', JPEG_QUALITY);

  const small = document.createElement('canvas');
  small.width = Math.max(1, Math.round(full.width * scale));
  small.height = Math.max(1, Math.round(full.height * scale));
  small.getContext('2d')?.drawImage(full, 0, 0, small.width, small.height);
  return small.toDataURL('image/jpeg', JPEG_QUALITY);
};
