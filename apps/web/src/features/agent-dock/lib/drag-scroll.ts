const USUAL_FRAME_MS = 1000 / 60;
const MAX_FRAME_MS = 50;

/** Turns a speed in pixels per frame into whole pixels to scroll by. */
export const createScrollStep = () => {
  let lastTime: number | null = null;
  let fraction = 0;

  return (speed: number, time: number) => {
    const elapsed = lastTime === null ? USUAL_FRAME_MS : time - lastTime;
    lastTime = speed === 0 ? null : time;
    const resumed = elapsed > MAX_FRAME_MS;
    if (speed === 0 || resumed) fraction = 0;
    const frames = resumed ? 1 : elapsed / USUAL_FRAME_MS;
    const distance = speed * frames + fraction;
    const pixels = Math.round(distance);
    fraction = distance - pixels;
    return pixels;
  };
};
