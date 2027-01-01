import type React from 'react';

import styles from './dock-icon.module.css';
import { drawings, type IconName, type IconShape } from './drawings';

const SWAY_ATTRIBUTE = 'data-swaying';

/** A hover animation plays to the end even when the pointer leaves early. */
const trackSway = (event: React.AnimationEvent<SVGSVGElement>) => {
  if (event.target !== event.currentTarget) return;
  event.currentTarget.toggleAttribute(
    SWAY_ATTRIBUTE,
    event.type === 'animationstart',
  );
};

const drawShape = ([Tag, { motion, ...shape }]: IconShape, index: number) => (
  <Tag key={index} data-motion={motion} {...shape} />
);

type Props = {
  name: IconName;
  className?: string;
  /** Pushes the icon to the end of a menu row. */
  trailing?: boolean;
};

export const DockIcon: React.FC<Props> = (props) => {
  const { name, className = '', trailing } = props;
  const drawing: { shapes: IconShape[]; motion?: string } = drawings[name];
  const shapes = drawing.shapes.map(drawShape);

  return (
    <svg
      viewBox='0 0 20 20'
      fill='none'
      stroke='currentColor'
      strokeLinecap='round'
      strokeLinejoin='round'
      aria-hidden
      data-icon={name}
      data-trailing={trailing || undefined}
      className={`${styles.icon} ${className}`}
      onAnimationStart={trackSway}
      onAnimationEnd={trackSway}
    >
      {drawing.motion ? <g data-motion={drawing.motion}>{shapes}</g> : shapes}
    </svg>
  );
};
