import { useLayoutEffect, useState, type RefObject } from 'react';

import { PANEL_HEIGHT } from '../lib/dock-geometry';

/** Shrinks the dock to a low window and places it along the edge. */
export const useStageFit = (area: RefObject<HTMLElement | null>) => {
  const [height, setHeight] = useState(PANEL_HEIGHT);

  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return;
    const measure = () => setHeight(element.clientHeight || PANEL_HEIGHT);
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, [area]);

  const scale = Math.min(1, height / PANEL_HEIGHT);
  const room = height - PANEL_HEIGHT * scale;

  return { scale, room, top: (offset: number) => room * offset };
};
