import {
  rectBetween,
  type Point,
  type Rect,
  type Size,
} from './screen-selection';

const MIN_AREA = { width: 28, height: 13 };
const MAX_AREA_HEIGHT = 320;
const SAME_COLOR = 12;
const TEXT_CONTRAST = 104;
const TEXT_REACH = 26;
const TEXT_SEARCH = 12;
const TEXT_MAX_HEIGHT = 40;
const TEXT_MAX_SPACE = 23;
const SAMPLE_PIXELS = 1_600_000;

/** Sum of the differences of the color channels of two pixels. */
const contrast = (data: Uint8ClampedArray, a: number, b: number) =>
  Math.abs(data[a]! - data[b]!) +
  Math.abs(data[a + 1]! - data[b + 1]!) +
  Math.abs(data[a + 2]! - data[b + 2]!);

/** Trims thin tails that stick out of a filled area. */
const coreBounds = (pixels: Uint32Array, stride: number, area: Rect): Rect => {
  if (pixels.length === area.width * area.height) return area;
  const insetX = Math.floor(area.width / 10);
  const insetY = Math.floor(area.height / 10);
  let left = area.x + area.width;
  let top = area.y + area.height;
  let right = area.x;
  let bottom = area.y;
  for (const pixel of pixels) {
    const y = Math.floor(pixel / stride);
    const x = pixel - y * stride;
    if (x >= area.x + insetX && x < area.x + area.width - insetX) {
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
    if (y >= area.y + insetY && y < area.y + area.height - insetY) {
      if (x < left) left = x;
      if (x > right) right = x;
    }
  }
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
};

/** Areas of one color: buttons, cards, fields, panels. */
const solidAreas = ({ width, height, data }: ImageData): Rect[] => {
  const size = width * height;
  const seen = new Uint8Array(size);
  const pixels = new Uint32Array(size);
  const areas: Rect[] = [];
  const maxWidth = width * 0.94;
  const maxHeight = Math.min(MAX_AREA_HEIGHT, height * 0.5);

  for (let first = 0; first < size; first += 1) {
    if (seen[first]) continue;
    const top = Math.floor(first / width);
    let left = first - top * width;
    let right = left;
    let bottom = top;
    let count = 1;
    seen[first] = 1;
    pixels[0] = first;
    const visit = (next: number) => {
      if (seen[next] || contrast(data, next * 4, first * 4) > SAME_COLOR)
        return;
      seen[next] = 1;
      pixels[count] = next;
      count += 1;
    };

    for (let i = 0; i < count; i += 1) {
      const current = pixels[i]!;
      const y = Math.floor(current / width);
      const x = current - y * width;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y > bottom) bottom = y;
      if (x > 0) visit(current - 1);
      if (x + 1 < width) visit(current + 1);
      if (y > top) visit(current - width);
      if (y + 1 < height) visit(current + width);
    }

    const box = {
      x: left,
      y: top,
      width: right - left + 1,
      height: bottom - top + 1,
    };
    const room = box.width * box.height;
    const fits =
      box.width >= MIN_AREA.width &&
      box.height >= MIN_AREA.height &&
      box.width <= maxWidth &&
      box.height <= maxHeight &&
      count >= room * 0.52 &&
      room <= size * 0.17;
    if (!fits) continue;
    const core = coreBounds(pixels.subarray(0, count), width, box);
    if (core.width >= MIN_AREA.width && core.height >= MIN_AREA.height)
      areas.push(core);
  }
  return areas.sort((a, b) => a.width * a.height - b.width * b.height);
};

/** The line of text near the point, found by its sharp edges. */
const textLine = (image: ImageData, point: Point): Rect | null => {
  const { width, height, data } = image;
  const isEdge = (x: number, y: number) => {
    const offset = (y * width + x) * 4;
    return contrast(data, offset, offset + 4) > TEXT_CONTRAST;
  };
  const hasText = (y: number) => {
    let edges = 0;
    const end = Math.min(width - 1, point.x + TEXT_REACH);
    for (let x = Math.max(0, point.x - TEXT_REACH); x < end; x += 1)
      if (isEdge(x, y) && ++edges >= 4) return true;
    return false;
  };

  let line = -1;
  for (let away = 0; away <= TEXT_SEARCH && line < 0; away += 1) {
    if (point.y + away < height && hasText(point.y + away))
      line = point.y + away;
    else if (point.y >= away && hasText(point.y - away)) line = point.y - away;
  }
  if (line < 0) return null;

  let top = line;
  let bottom = line;
  while (top > 0 && line - top < 36 && hasText(top - 1)) top -= 1;
  while (bottom + 1 < height && bottom - line < 36 && hasText(bottom + 1))
    bottom += 1;
  if (bottom - top < 3 || bottom - top > TEXT_MAX_HEIGHT) return null;

  const columnHasEdge = (x: number) => {
    for (let y = top; y <= bottom; y += 1) if (isEdge(x, y)) return true;
    return false;
  };
  const reach = (step: 1 | -1) => {
    let last = point.x;
    for (
      let x = point.x;
      x >= 0 && x < width - 1 && Math.abs(last - x) <= TEXT_MAX_SPACE;
      x += step
    )
      if (columnHasEdge(x)) last = x;
    return last;
  };
  const left = reach(-1);
  const right = reach(1);
  if (right - left < 16 || right - left > width * 0.93) return null;

  const pad = Math.max(5, Math.round((bottom - top) / 2));
  return rectBetween(
    { x: Math.max(0, left - pad), y: Math.max(0, top - pad) },
    {
      x: Math.min(width, right + pad + 2),
      y: Math.min(height, bottom + pad + 1),
    },
  );
};

const samplePicture = (picture: ImageBitmap, view: Size) => {
  const scale = Math.min(
    1,
    Math.sqrt(SAMPLE_PIXELS / Math.max(1, view.width * view.height)),
  );
  const width = Math.max(1, Math.round(view.width * scale));
  const height = Math.max(1, Math.round(view.height * scale));
  const context = new OffscreenCanvas(width, height).getContext('2d', {
    willReadFrequently: true,
  });
  context?.drawImage(picture, 0, 0, width, height);
  return context?.getImageData(0, 0, width, height);
};

/** Returns a search for the thing on the screen that the pointer is over. */
export const findScreenTargets = (picture: ImageBitmap, view: Size) => {
  const image = samplePicture(picture, view);
  if (!image) return () => null;
  const scaleX = image.width / view.width;
  const scaleY = image.height / view.height;
  const areas = solidAreas(image);

  return (point: Point): Rect | null => {
    const at = {
      x: Math.min(image.width - 1, Math.floor(point.x * scaleX)),
      y: Math.min(image.height - 1, Math.floor(point.y * scaleY)),
    };
    const area = areas.find(
      ({ x, y, width, height }) =>
        x <= at.x && at.x < x + width && y <= at.y && at.y < y + height,
    );
    const target = area ?? textLine(image, at);
    if (!target) return null;
    return rectBetween(
      { x: Math.floor(target.x / scaleX), y: Math.floor(target.y / scaleY) },
      {
        x: Math.min(view.width, Math.ceil((target.x + target.width) / scaleX)),
        y: Math.min(
          view.height,
          Math.ceil((target.y + target.height) / scaleY),
        ),
      },
    );
  };
};
