import { useLayoutEffect, useRef } from 'react';

import { prefersReducedMotion } from '../../../shared/lib';

const ONE_ROW_HEIGHT = 40;
const DURATION_MS = 300;

/** Springs the composer to its new height when the draft gets another row. */
export const useComposerResize = (draft: string) => {
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const height = useRef<number>(null);
  const animation = useRef<Animation>(null);

  useLayoutEffect(() => {
    const box = form.current;
    const field = input.current;
    if (!box || !field) return;
    const measure = () => box.getBoundingClientRect().height;
    const from = animation.current ? measure() : height.current;
    animation.current?.cancel();
    animation.current = null;
    box.removeAttribute('data-resizing');
    box.toggleAttribute('data-multiline', field.offsetHeight > ONE_ROW_HEIGHT);

    const to = measure();
    height.current = to;
    if (!from || Math.abs(to - from) < 1 || prefersReducedMotion()) return;
    const resize = box.animate(
      [{ height: `${from}px` }, { height: `${to}px` }],
      {
        duration: DURATION_MS,
        easing: getComputedStyle(box).getPropertyValue('--resize-ease'),
      },
    );
    box.setAttribute('data-resizing', '');
    animation.current = resize;
    resize.addEventListener('finish', () => {
      animation.current = null;
      box.removeAttribute('data-resizing');
    });
  }, [draft]);

  return { form, input };
};
