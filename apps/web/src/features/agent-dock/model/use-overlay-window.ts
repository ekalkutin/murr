import { useEffect, useEffectEvent } from 'react';

import type { DockWindowApi } from '@murr/platform';

/** Lets clicks through the empty parts of the dock window. */
export const useOverlayWindow = (
  overlay: DockWindowApi | undefined,
  onBlur: () => void,
) => {
  const blur = useEffectEvent(onBlur);

  useEffect(() => {
    if (!overlay) return;
    const trackPointer = ({ target }: PointerEvent) =>
      overlay.setPointerInside(
        target instanceof Element && !target.matches('html, body, #root'),
      );
    const handleBlur = () => blur();
    window.addEventListener('pointermove', trackPointer);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('pointermove', trackPointer);
      window.removeEventListener('blur', handleBlur);
    };
  }, [overlay]);
};
