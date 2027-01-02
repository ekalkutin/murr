import { useEffect, type RefObject } from 'react';

const INTERACTIVE = 'button, a, [role=button], [role=link], [role=menuitem]';

/** Follows the whole button or link around the element, not only the element. */
export const useHoverGroup = (
  ref: RefObject<Element | null>,
  onChange: (isHovered: boolean) => void,
): void => {
  useEffect(() => {
    const element = ref.current;
    const group = element?.closest(INTERACTIVE) ?? element;
    if (!group) return;
    const listeners = new AbortController();
    const { signal } = listeners;
    group.addEventListener('pointerenter', () => onChange(true), { signal });
    group.addEventListener('pointerleave', () => onChange(false), { signal });
    group.addEventListener(
      'focusin',
      ({ target }) => {
        if (target instanceof Element && target.matches(':focus-visible'))
          onChange(true);
      },
      { signal },
    );
    group.addEventListener('focusout', () => onChange(false), { signal });
    return () => listeners.abort();
  }, [ref, onChange]);
};
