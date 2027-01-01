import type React from 'react';
import { useEffect, useRef } from 'react';

import { watchScrollFades } from '../lib/scroll-fades';

import styles from './agent-dock.module.css';

type Props = {
  ref?: React.RefObject<HTMLDivElement | null>;
  className?: string;
  children: React.ReactNode;
};

/** A scrolling part of a menu that fades where it continues. */
export const FadingList: React.FC<Props> = (props) => {
  const { ref, className = '', children } = props;
  const ownRef = useRef<HTMLDivElement>(null);
  const list = ref ?? ownRef;

  useEffect(
    () => (list.current ? watchScrollFades(list.current) : undefined),
    [list],
  );

  return (
    <div
      ref={list}
      className={`${styles.fades} scrollbar-none overflow-y-auto overscroll-contain [--fade:24px] *:overflow-y-clip ${className}`}
    >
      {children}
    </div>
  );
};
