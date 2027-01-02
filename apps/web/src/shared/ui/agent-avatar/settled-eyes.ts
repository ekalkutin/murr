const SAME_FRAMES = 3;
/** An eye that only looks around changes less from frame to frame. */
const MAX_CHANGE = 0.04;

/** The area of an eye relative to its shape: a blink flattens it. */
export const eyeArea = (transform: string): number => {
  const [a = 0, b = 0, c = 0, d = 0] =
    transform.match(/-?[\d.]+/g)?.map(Number) ?? [];
  return Math.abs(a * d - b * c);
};

export const eyeOpenness = (root: Element | null): number => {
  let total = 0;
  for (const eye of root?.querySelectorAll('mask path[transform]') ?? [])
    total += eyeArea(eye.getAttribute('transform') ?? '');
  return total;
};

/** Neither blinks nor changes the face. */
export const isSettled = (openness: number[]): boolean => {
  const last = openness.slice(-SAME_FRAMES);
  return (
    last.length === SAME_FRAMES &&
    Math.max(...last) - Math.min(...last) <= MAX_CHANGE * Math.max(...last)
  );
};
