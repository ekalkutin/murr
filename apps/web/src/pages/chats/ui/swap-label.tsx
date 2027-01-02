import type React from 'react';
import { useLayoutEffect, useRef, useState } from 'react';

import { REDUCED_MOTION } from '../../../shared/lib';

const RESIZE = { duration: 240, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' };

/** Scale of the parents does not change it, unlike the bounding box. */
const layoutWidth = (element: HTMLElement) => getComputedStyle(element).width;

type Props = {
  text: string;
};

/** When the text changes, the old one leaves to the left and the new one comes from there. */
export const SwapLabel: React.FC<Props> = (props) => {
  const { text } = props;
  const [shown, setShown] = useState<{ text: string; previous?: string }>({
    text,
  });
  const boxRef = useRef<HTMLSpanElement>(null);
  const previousRef = useRef<HTMLSpanElement>(null);
  const { previous } = shown;

  if (shown.text !== text) setShown({ text, previous: shown.text });

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box || !previousRef.current) return;
    if (window.matchMedia(REDUCED_MOTION).matches) return;
    const resizing = box.animate(
      [
        { width: layoutWidth(previousRef.current) },
        { width: layoutWidth(box) },
      ],
      RESIZE,
    );
    return () => resizing.cancel();
  }, [shown]);

  return (
    <span
      ref={boxRef}
      className='relative inline-block overflow-hidden align-top whitespace-nowrap'
    >
      <span
        key={text}
        className={`inline-block ${previous === undefined ? '' : 'animate-chat-label-entry'}`}
      >
        {text}
      </span>
      {previous !== undefined && (
        <span
          ref={previousRef}
          key={`previous-${previous}`}
          aria-hidden
          className='absolute top-0 left-0 animate-chat-label-exit opacity-0'
        >
          {previous}
        </span>
      )}
    </span>
  );
};
