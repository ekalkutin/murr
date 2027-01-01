import { clamp } from './dock-geometry';

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type Rect = Point & Size;

export const MIN_SELECTION = 6;
const GRAB = 10;
const CORNER_INSET = 6;
const OUTLINE = 3;
const PANEL_GAP = 12;

/** Fits the picture into the view and centers it. */
export const fitRect = (picture: Size, view: Size): Rect => {
  const scale = Math.min(
    view.width / picture.width,
    view.height / picture.height,
  );
  const width = Math.round(picture.width * scale);
  const height = Math.round(picture.height * scale);
  return {
    x: Math.round((view.width - width) / 2),
    y: Math.round((view.height - height) / 2),
    width,
    height,
  };
};

export const rectBetween = (from: Point, to: Point): Rect => ({
  x: Math.min(from.x, to.x),
  y: Math.min(from.y, to.y),
  width: Math.abs(to.x - from.x),
  height: Math.abs(to.y - from.y),
});

export const shiftRect = (rect: Rect, by: Point, view: Size): Rect => ({
  ...rect,
  x: clamp(rect.x + by.x, 0, view.width - rect.width),
  y: clamp(rect.y + by.y, 0, view.height - rect.height),
});

export const growRect = (rect: Rect, by: Point, view: Size): Rect => ({
  ...rect,
  width: clamp(rect.width + by.x, MIN_SELECTION, view.width - rect.x),
  height: clamp(rect.height + by.y, MIN_SELECTION, view.height - rect.y),
});

export const covers = (rect: Rect, { x, y }: Point) =>
  x >= rect.x &&
  y >= rect.y &&
  x <= rect.x + rect.width &&
  y <= rect.y + rect.height;

/**
 * The part of the frame under the point. Corners resize the area around the
 * anchor, edges have no anchor and move it.
 */
export const gripAt = (rect: Rect, point: Point) => {
  const x = point.x - rect.x;
  const y = point.y - rect.y;
  const left = x < rect.width / 2;
  const top = y < rect.height / 2;
  const insetX = left ? x : rect.width - x;
  const insetY = top ? y : rect.height - y;
  if (insetX < -GRAB || insetY < -GRAB) return null;

  const side = Math.min(rect.width, rect.height);
  const edge = Math.min(GRAB, Math.floor(side / 4));
  const corner = covers(rect, point) ? Math.max(edge, CORNER_INSET) : GRAB;
  if (insetX <= corner && insetY <= corner)
    return {
      cursor: left === top ? 'nwse-resize' : 'nesw-resize',
      anchor: {
        x: left ? rect.x + rect.width : rect.x,
        y: top ? rect.y + rect.height : rect.y,
      },
    };

  const inset = Math.min(insetX, insetY);
  return inset >= -OUTLINE && inset <= edge
    ? { cursor: 'move', anchor: null }
    : null;
};

/** Finds room for the question: below the area, above it or beside it. */
export const placePanel = (view: Size, selection: Rect, panel: Size): Rect => {
  const start = PANEL_GAP;
  const right = view.width - PANEL_GAP;
  const bottom = view.height - PANEL_GAP;
  const width = Math.max(1, Math.min(panel.width, right - start));
  const height = Math.max(1, Math.min(panel.height, bottom - start));
  const size = { width, height };

  const center = selection.x + Math.round((selection.width - width) / 2);
  const x = clamp(center, start, right - width);
  const below = selection.y + selection.height + PANEL_GAP;
  const above = selection.y - height - PANEL_GAP;
  if (below + height <= bottom) return { x, y: below, ...size };
  if (above >= start) return { x, y: above, ...size };

  const y = Math.max(start, Math.min(selection.y, bottom - height));
  const after = selection.x + selection.width + PANEL_GAP;
  const before = selection.x - width - PANEL_GAP;
  if (after + width <= right) return { x: after, y, ...size };
  if (before >= start) return { x: before, y, ...size };
  const roomBelow = bottom - below >= selection.y - start;
  return { x, y: roomBelow ? bottom - height : start, ...size };
};
