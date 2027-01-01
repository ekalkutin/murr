export const SEAT = 44;
const SEAT_GAP = 10;
export const SEAT_PITCH = SEAT + SEAT_GAP;
const MAX_SEAT_VIEW = 8 * SEAT_PITCH + SEAT / 2;
export const SEAT_VIEW_INSET = 4;

export const DOCK_PAD = 10;
export const DOCK_WIDTH = SEAT + DOCK_PAD * 2;
export const PANEL_GAP = 18;
export const PANEL_WIDTH = 380;
export const PANEL_HEIGHT = 560;
const PANEL_RADIUS = 24;
export const STAGE_WIDTH = PANEL_WIDTH + PANEL_GAP + DOCK_WIDTH;
export const DOCK_LEFT = STAGE_WIDTH - DOCK_WIDTH;
export const SEAT_CENTER_X = DOCK_LEFT + DOCK_WIDTH / 2;

/** Room around the stage for the shapes that stretch out of it. */
export const LIQUID_PAD = 40;
export const LIQUID_WIDTH = STAGE_WIDTH + LIQUID_PAD + 60;
export const LIQUID_HEIGHT = PANEL_HEIGHT + LIQUID_PAD * 2;
export const LIQUID_BLEED = 1;

const SHOULDER = 28;
const LEG_WIDTH = DOCK_WIDTH - SHOULDER;
const LEG_HEIGHT = 40;
const CORNER_EASE = 0.7;
const HANDLE_GAP = 11;
const NECK_HALF_HEIGHT = 30;
const NECK_WAIST = 10;
const SCREEN_EDGE = LIQUID_PAD + STAGE_WIDTH;
const LEG_START = SCREEN_EDGE - LEG_WIDTH;

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const seatsHeight = (seats: number) => seats * SEAT_PITCH;

/** Height of the visible part of the seat list. */
export const seatView = (seats: number) =>
  Math.min(seatsHeight(seats), MAX_SEAT_VIEW);

export const dockHeight = (seats: number) =>
  DOCK_PAD * 2 + seatView(seats) + SEAT;

export const seatViewTop = (height: number) =>
  (PANEL_HEIGHT - height) / 2 + DOCK_PAD - SEAT_VIEW_INSET;

export const seatCenterY = (index: number, seats: number) =>
  seatViewTop(dockHeight(seats)) +
  SEAT_VIEW_INSET +
  index * SEAT_PITCH +
  SEAT / 2;

export const addCenterY = (seats: number) =>
  seatViewTop(dockHeight(seats)) + SEAT_VIEW_INSET + seatView(seats) + SEAT / 2;

export const dockBand = (height: number, stretch: number) => {
  const top = LIQUID_PAD + (PANEL_HEIGHT - height) / 2;
  return {
    top: top - Math.max(0, stretch),
    bottom: top + height + Math.max(0, -stretch),
  };
};

type Point = { x: number; y: number };

const easedCorner = (from: Point, corner: Point, to: Point) => {
  const toward = (start: Point) =>
    `${start.x + (corner.x - start.x) * CORNER_EASE} ${start.y + (corner.y - start.y) * CORNER_EASE}`;
  return `C ${toward(from)} ${toward(to)} ${to.x} ${to.y}`;
};

/** The body, with legs that widen toward the edge of the screen. */
export const dockPath = (height: number, stretch: number, inset = 0) => {
  const { top, bottom } = dockBand(height, stretch);
  const side = LIQUID_PAD + DOCK_LEFT + inset;
  const topTip = { x: SCREEN_EDGE, y: top - LEG_HEIGHT };
  const topBend = { x: LEG_START, y: top };
  const topSide = { x: side, y: top + SHOULDER };
  const bottomSide = { x: side, y: bottom - SHOULDER };
  const bottomBend = { x: LEG_START, y: bottom };
  const bottomTip = { x: SCREEN_EDGE, y: bottom + LEG_HEIGHT };
  return [
    `M ${LIQUID_WIDTH} ${topTip.y}`,
    `L ${topTip.x} ${topTip.y}`,
    easedCorner(topTip, { x: SCREEN_EDGE, y: top }, topBend),
    easedCorner(topBend, { x: side, y: top }, topSide),
    `L ${bottomSide.x} ${bottomSide.y}`,
    easedCorner(bottomSide, { x: side, y: bottom }, bottomBend),
    easedCorner(bottomBend, { x: SCREEN_EDGE, y: bottom }, bottomTip),
    `L ${LIQUID_WIDTH} ${bottomTip.y}`,
    'Z',
  ].join(' ');
};

export const handlePath = (height: number, stretch: number) => {
  const { bottom } = dockBand(height, stretch);
  const start = { x: LEG_START, y: bottom + HANDLE_GAP };
  const end = { x: SCREEN_EDGE - HANDLE_GAP, y: bottom + LEG_HEIGHT };
  return `M ${start.x} ${start.y} ${easedCorner(start, { x: end.x, y: start.y }, end)}`;
};

/** Cuts the glow of the filter off the sides of the dock. */
export const liquidClip = (height: number, stretch: number) => {
  const { top, bottom } = dockBand(height, stretch);
  const side = LIQUID_PAD + DOCK_LEFT - 2;
  return `polygon(0 0, ${side}px 0, ${side}px ${top}px, 100% ${top}px, 100% ${bottom}px, ${side}px ${bottom}px, ${side}px 100%, 0 100%)`;
};

const neckCenterInBand = (
  centerY: number,
  size: number,
  height: number,
  stretch: number,
) => {
  const { top, bottom } = dockBand(height, stretch);
  const middle = (bottom + top) / 2 - LIQUID_PAD;
  const travel = Math.max(0, (bottom - top) / 2 - size * NECK_HALF_HEIGHT);
  return clamp(centerY, middle - travel, middle + travel);
};

/** The bridge between the dock and the panel. */
export const neckPath = (
  centerY: number,
  size: number,
  height: number,
  stretch: number,
) => {
  if (size <= 0) return '';
  const y = LIQUID_PAD + neckCenterInBand(centerY, size, height, stretch);
  const panel = LIQUID_PAD + DOCK_LEFT - PANEL_GAP;
  const dock = LIQUID_PAD + DOCK_LEFT;
  const middle = (panel + dock) / 2;
  const waist = NECK_WAIST * size;
  const reach = NECK_HALF_HEIGHT * size;
  const bend = PANEL_GAP * 0.3;
  const half = (sign: 1 | -1) => ({
    edge: y + sign * reach,
    narrow: y + sign * waist,
    pull: y + sign * (waist + (reach - waist) * 0.35),
  });
  const top = half(-1);
  const bottom = half(1);
  return [
    `M ${panel - 12} ${top.edge}`,
    `L ${panel} ${top.edge}`,
    `C ${panel} ${top.pull} ${middle - bend} ${top.narrow} ${middle} ${top.narrow}`,
    `C ${middle + bend} ${top.narrow} ${dock} ${top.pull} ${dock} ${top.edge}`,
    `L ${dock + 12} ${top.edge}`,
    `L ${dock + 12} ${bottom.edge}`,
    `L ${dock} ${bottom.edge}`,
    `C ${dock} ${bottom.pull} ${middle + bend} ${bottom.narrow} ${middle} ${bottom.narrow}`,
    `C ${middle - bend} ${bottom.narrow} ${panel} ${bottom.pull} ${panel} ${bottom.edge}`,
    `L ${panel - 12} ${bottom.edge}`,
    'Z',
  ].join(' ');
};

/** Until this progress the drop slides out of the dock, then it grows. */
const SLIDE_END = 0.42;

/** Goes through three values with a smooth speed between the two stages. */
const stagedCurve = (
  progress: number,
  start: number,
  middle: number,
  end: number,
) => {
  const first = (middle - start) / SLIDE_END;
  const second = (end - middle) / (1 - SLIDE_END);
  const limit = Math.min(Math.abs(first), Math.abs(second)) * 3;
  const through =
    Math.sign(end - start) * Math.min(Math.abs(end - start), limit);
  const hermite = (
    t: number,
    from: number,
    to: number,
    speedFrom: number,
    speedTo: number,
    span: number,
  ) => {
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * from +
      (t3 - 2 * t2 + t) * span * speedFrom +
      (-2 * t3 + 3 * t2) * to +
      (t3 - t2) * span * speedTo
    );
  };
  if (progress <= SLIDE_END)
    return hermite(progress / SLIDE_END, start, middle, 0, through, SLIDE_END);
  if (progress <= 1) {
    const span = 1 - SLIDE_END;
    const t = (progress - SLIDE_END) / span;
    return hermite(t, middle, end, through, second, span);
  }
  return end + second * (progress - 1);
};

type PanelState = {
  /** 0 is closed, 1 is open. */
  progress: number;
  /** 0 takes the opening curve, 1 takes the closing one. */
  closing: number;
  originY: number;
  dockHeight: number;
};

export const panelShape = (state: PanelState) => {
  const { originY, dockHeight: height } = state;
  const progress = Math.max(0, state.progress);
  const closing = clamp(state.closing, 0, 1);

  const slide = Math.min(1, progress / SLIDE_END);
  const start = SEAT_CENTER_X + SEAT / 2;
  const end = DOCK_LEFT - PANEL_GAP;
  const right = start + (end - start) * (1 - (1 - slide) ** 2);

  const seatTop = originY - SEAT / 2;
  const roomTop = (PANEL_HEIGHT - height) / 2 + DOCK_PAD;
  const roomBottom = (PANEL_HEIGHT + height) / 2 - DOCK_PAD;
  const dropTop = Math.max(roomTop, originY - SEAT * 1.1);
  const dropBottom = Math.min(roomBottom, originY + SEAT * 1.1);
  const top = stagedCurve(
    progress,
    seatTop,
    roomTop + (dropTop - roomTop) * closing,
    0,
  );
  const bottom = stagedCurve(
    progress,
    seatTop + SEAT,
    roomBottom + (dropBottom - roomBottom) * closing,
    PANEL_HEIGHT,
  );

  const panelHeight = bottom - top;
  const width = SEAT + (PANEL_WIDTH - SEAT) * progress ** (1 + 0.7 * closing);
  const heightProgress = (panelHeight - SEAT) / (PANEL_HEIGHT - SEAT);
  const openNeck = (progress - SLIDE_END * 0.8) / 0.3;
  const closeNeck = (progress - 0.16) / 0.2;

  return {
    left: right - width,
    top,
    width: Math.max(0, width),
    height: Math.max(0, panelHeight),
    radius: SEAT / 2 + (PANEL_RADIUS - SEAT / 2) * Math.min(1, heightProgress),
    visible: progress > 0.001 || heightProgress > 0.001,
    grown: Math.min(progress, heightProgress),
    /** How much room the neck has, from 0 to 1. */
    neckRoom: clamp(openNeck + (closeNeck - openNeck) * closing, 0, 1),
  };
};
