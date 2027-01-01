import type React from 'react';
import { useEffect, useState } from 'react';

const TUCK_DELAY_MS = 900;

/**
 * Tells whether the pointer or the keyboard is on the dock. React events also
 * bubble from menus in portals, so an open menu counts as a part of the dock.
 */
export const useDockPresence = () => {
  const [pointerInside, setPointerInside] = useState(false);
  const [focusInside, setFocusInside] = useState(false);

  return {
    pointerInside,
    present: pointerInside || focusInside,
    listeners: {
      onPointerEnter: () => setPointerInside(true),
      onPointerLeave: () => setPointerInside(false),
      onFocus: ({ target }: React.FocusEvent) =>
        setFocusInside(
          target.matches(':focus-visible') || target.closest('[role=menu]')
            ? true
            : false,
        ),
      onBlur: () => setFocusInside(false),
    },
  };
};

/** True when nobody has used the dock for a while. */
export const useIdle = (inUse: boolean) => {
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    if (inUse) return;
    const timer = window.setTimeout(() => setIdle(true), TUCK_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      setIdle(false);
    };
  }, [inUse]);

  return idle;
};
