import { useEffect, useEffectEvent, useRef } from 'react';

/**
 * React events also bubble from menus in portals, so a press in a menu of the
 * component counts as a press inside it.
 */
export const useOutsidePress = (onOutsidePress: () => void) => {
  const pressedInside = useRef(false);
  const handlePress = useEffectEvent(() => {
    if (!pressedInside.current) onOutsidePress();
    pressedInside.current = false;
  });

  useEffect(() => {
    const listener = () => handlePress();
    window.addEventListener('pointerdown', listener);
    return () => window.removeEventListener('pointerdown', listener);
  }, []);

  return () => {
    pressedInside.current = true;
  };
};
