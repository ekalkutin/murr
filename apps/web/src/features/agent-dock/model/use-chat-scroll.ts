import { useEffect, useRef } from 'react';

import { markScrollFades } from '../lib/scroll-fades';

const STICK_DISTANCE = 80;
const THUMB_INSET = 6;
const THUMB_MIN_HEIGHT = 24;
const THUMB_HIDE_MS = 900;
const INPUT_MS = 1000;

/** Keeps the newest message in view and draws the thin scrollbar. */
export const useChatScroll = () => {
  const log = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = log.current;
    const bar = thumb.current;
    const area = list?.parentElement;
    if (!list || !bar || !area || !content.current) return;
    const listeners = new AbortController();
    const { signal } = listeners;
    let sticky = true;
    let lastTop = 0;
    let inputAt = -Infinity;
    let pointerInside = false;
    let hideTimer = 0;

    const placeThumb = () => {
      const range = list.scrollHeight - list.clientHeight;
      bar.toggleAttribute('data-scrollable', range > 1);
      if (range <= 1) return;
      const track = list.clientHeight - 2 * THUMB_INSET;
      const size = Math.max(
        THUMB_MIN_HEIGHT,
        (track * list.clientHeight) / list.scrollHeight,
      );
      const top = THUMB_INSET + ((track - size) * list.scrollTop) / range;
      bar.style.height = `${size}px`;
      bar.style.transform = `translateY(${top}px)`;
    };
    const showThumb = () => {
      window.clearTimeout(hideTimer);
      bar.setAttribute('data-shown', '');
      if (pointerInside) return;
      hideTimer = window.setTimeout(
        () => bar.removeAttribute('data-shown'),
        THUMB_HIDE_MS,
      );
    };
    const update = () => {
      markScrollFades(list);
      placeThumb();
    };
    const onScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = list;
      if (scrollHeight - scrollTop - clientHeight < STICK_DISTANCE)
        sticky = true;
      else if (scrollTop < lastTop) sticky = false;
      lastTop = scrollTop;
      update();
      if (performance.now() - inputAt < INPUT_MS) showThumb();
    };
    const onInput = () => {
      inputAt = performance.now();
    };
    const onPointer = (inside: boolean) => () => {
      pointerInside = inside;
      showThumb();
    };

    const sizes = new ResizeObserver(() => {
      if (sticky) list.scrollTop = list.scrollHeight;
      update();
    });
    sizes.observe(list);
    sizes.observe(content.current);
    list.addEventListener('scroll', onScroll, { signal });
    list.addEventListener('wheel', onInput, { signal, passive: true });
    list.addEventListener('pointerdown', onInput, { signal });
    area.addEventListener('pointerenter', onPointer(true), { signal });
    area.addEventListener('pointerleave', onPointer(false), { signal });
    return () => {
      listeners.abort();
      sizes.disconnect();
      window.clearTimeout(hideTimer);
    };
  }, []);

  return { log, content, thumb };
};
