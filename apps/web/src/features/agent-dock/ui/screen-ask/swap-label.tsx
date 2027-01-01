import type React from 'react';
import { useLayoutEffect, useRef, useState } from 'react';

import { prefersReducedMotion } from '../../../../shared/lib';

const SHOWN = { opacity: 1, transform: 'none', filter: 'blur(0)' };
const AWAY = { opacity: 0, transform: 'translateX(-6px)', filter: 'blur(6px)' };
const ENTER = { duration: 320, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' };
const LEAVE = { duration: 180, easing: 'ease' };
const RESIZE = { duration: 240, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' };

type Props = { text: string };

/** Replaces the old text with the new one in place. */
export const SwapLabel: React.FC<Props> = (props) => {
  const { text } = props;
  const box = useRef<HTMLSpanElement>(null);
  const entering = useRef<HTMLSpanElement>(null);
  const leaving = useRef<HTMLSpanElement>(null);
  const width = useRef<number>(null);
  const [shown, setShown] = useState(text);
  const [old, setOld] = useState<string | null>(null);
  if (text !== shown) {
    setOld(prefersReducedMotion() ? null : shown);
    setShown(text);
  }

  useLayoutEffect(() => {
    if (!box.current) return;
    const from = width.current;
    const to = box.current.getBoundingClientRect().width;
    width.current = to;
    if (from === null || prefersReducedMotion()) return;
    box.current.animate([{ width: `${from}px` }, { width: `${to}px` }], RESIZE);
    entering.current?.animate([AWAY, SHOWN], ENTER);
    leaving.current
      ?.animate([SHOWN, AWAY], { ...LEAVE, fill: 'forwards' })
      .addEventListener('finish', () => setOld(null));
  }, [shown]);

  return (
    <span
      ref={box}
      className='relative inline-block overflow-hidden whitespace-nowrap'
    >
      <span ref={entering} className='inline-block'>
        {shown}
      </span>
      {old !== null && (
        <span ref={leaving} aria-hidden className='absolute top-0 left-0'>
          {old}
        </span>
      )}
    </span>
  );
};
