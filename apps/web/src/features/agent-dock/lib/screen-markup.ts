import { rectBetween, type Point, type Rect } from './screen-selection';

export const MarkTool = {
  Arrow: 'arrow',
  Box: 'box',
  Pen: 'pen',
  Highlight: 'highlight',
  Cover: 'cover',
} as const;
export type MarkTool = (typeof MarkTool)[keyof typeof MarkTool];

/** Points are in pixels of the whole picture. */
export type Mark = {
  tool: MarkTool;
  start: Point;
  end: Point;
  /** Points between the ends of a pen stroke. */
  line: Point[];
  weight: number;
};

const INK = 'rgb(240 47 67)';
const INK_OUTLINE = 'rgb(255 255 255 / 90%)';
const HIGHLIGHT = 'rgb(255 211 0 / 45%)';
const ARROW_ANGLE = 0.5;

const tracePath = (context: CanvasRenderingContext2D, mark: Mark) => {
  const { tool, start, end, line, weight } = mark;
  const { x, y, width, height } = rectBetween(start, end);
  context.beginPath();
  if (tool === MarkTool.Box) {
    context.roundRect(x, y, width, height, weight);
    return;
  }
  context.moveTo(start.x, start.y);
  for (const point of line) context.lineTo(point.x, point.y);
  context.lineTo(end.x, end.y);
  if (tool !== MarkTool.Arrow) return;

  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  const length = Math.min(6 * weight, Math.hypot(width, height) * 0.45);
  for (const side of [angle - ARROW_ANGLE, angle + ARROW_ANGLE]) {
    context.moveTo(end.x, end.y);
    context.lineTo(
      end.x - length * Math.cos(side),
      end.y - length * Math.sin(side),
    );
  }
};

const paintMarks = (
  context: CanvasRenderingContext2D,
  area: Rect,
  marks: Mark[],
) => {
  const fill = (tool: MarkTool, color: string) => {
    context.fillStyle = color;
    for (const mark of marks) {
      if (mark.tool !== tool) continue;
      const { x, y, width, height } = rectBetween(mark.start, mark.end);
      context.fillRect(x, y, width, height);
    }
  };

  context.save();
  context.translate(-area.x, -area.y);
  context.lineCap = 'round';
  context.lineJoin = 'round';
  fill(MarkTool.Highlight, HIGHLIGHT);
  for (const mark of marks) {
    if (mark.tool === MarkTool.Highlight || mark.tool === MarkTool.Cover)
      continue;
    tracePath(context, mark);
    context.strokeStyle = INK_OUTLINE;
    context.lineWidth = mark.weight * 1.65;
    context.stroke();
    context.strokeStyle = INK;
    context.lineWidth = mark.weight;
    context.stroke();
  }
  // Goes last so that nothing shows through the hidden details.
  fill(MarkTool.Cover, 'black');
  context.restore();
};

/** Draws an area of the picture with its marks over the whole canvas. */
export const drawArea = (
  canvas: HTMLCanvasElement,
  picture: ImageBitmap,
  area: Rect,
  marks: Mark[],
) => {
  const { x, y, width, height } = area;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) return;
  context.drawImage(picture, x, y, width, height, 0, 0, width, height);
  paintMarks(context, area, marks);
};
