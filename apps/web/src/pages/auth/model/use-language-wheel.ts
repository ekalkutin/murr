import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type TouchEvent,
} from 'react';

import { locales, systemLanguage, type Preference } from '../../../shared/i18n';

const choices = [...locales, systemLanguage] as const;
const choiceAt = (index: number) =>
  choices[((index % choices.length) + choices.length) % choices.length]!;

type Options = {
  initial: Preference;
  onConfirm: (value: Preference) => void;
  onCancel?: () => void;
};

export const useLanguageWheel = ({ initial, onConfirm, onCancel }: Options) => {
  const [index, setIndex] = useState(() => choices.indexOf(initial));
  const selected = choiceAt(index);
  const title = useRef<HTMLHeadingElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const group = useRef<HTMLDivElement>(null);
  const active = useRef<HTMLButtonElement>(null);
  const touchY = useRef(0);

  const move = (step: number) => setIndex((current) => current + step);

  useLayoutEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    if (group.current?.contains(document.activeElement)) {
      active.current?.focus({ preventScroll: true });
    }
  }, [index]);

  useEffect(() => {
    const element = panel.current;
    if (!element) return;
    let accumulated = 0;
    let lastEvent = 0;
    let lastStep = -Infinity;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY))
        return;
      event.preventDefault();
      const now = event.timeStamp;
      const delta =
        event.deltaY *
        (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1 : 20);
      if (now - lastEvent > 140 || accumulated * delta < 0) accumulated = 0;
      lastEvent = now;
      if (now - lastStep < 240) return;
      accumulated += delta;
      if (Math.abs(accumulated) < 20) return;
      const step = Math.sign(accumulated);
      setIndex((current) => current + step);
      accumulated = 0;
      lastStep = now;
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') onCancel?.();
    if (
      event.key === 'Enter' &&
      (event.target === title.current || event.target === active.current)
    ) {
      event.preventDefault();
      onConfirm(selected);
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      move(event.key === 'ArrowUp' ? -1 : 1);
    }
  };

  const onTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    touchY.current = event.touches[0]!.clientY;
  };
  const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const distance = touchY.current - event.changedTouches[0]!.clientY;
    if (Math.abs(distance) > 24) move(Math.sign(distance));
  };

  // The outer rows enter and leave the visible window during a step.
  const items = [-2, -1, 0, 1, 2].map((offset) => ({
    key: index + offset,
    value: choiceAt(index + offset),
    offset,
  }));

  return {
    selected,
    title,
    panelProps: { ref: panel, onKeyDown },
    wheelProps: {
      items,
      active,
      onMove: move,
      groupProps: { ref: group, onTouchStart, onTouchEnd },
    },
  };
};
