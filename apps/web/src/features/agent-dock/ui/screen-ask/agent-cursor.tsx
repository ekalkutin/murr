import type React from 'react';
import { useId, useLayoutEffect, useRef, useState } from 'react';

import type { Agent } from '../../../../entities/agent';
import type { Point, Size } from '../../lib/screen-selection';

import styles from './screen-ask.module.css';

const ARROW =
  'M119 163C109 129 135 105 168 115L499 218C540 231 541 272 504 286L397 323C361 335 344 353 331 388L296 485C283 525 241 526 229 487Z';
const GLOWING_TIPS = [
  { cx: 135, cy: 135 },
  { cx: 510, cy: 255 },
  { cx: 263, cy: 494 },
];
const NAME_OFFSET = 18;
const EDGE_GAP = 6;

const Arrow: React.FC = () => {
  const id = useId();

  return (
    <svg viewBox='0 0 640 640' className={styles.arrow}>
      <filter
        id={`${id}-glow`}
        filterUnits='userSpaceOnUse'
        width='640'
        height='640'
        colorInterpolationFilters='sRGB'
      >
        <feDropShadow
          dx='0'
          dy='0'
          stdDeviation='36'
          floodColor='currentColor'
          floodOpacity='.8'
        />
      </filter>
      {GLOWING_TIPS.map((tip, index) => (
        <radialGradient
          key={index}
          id={`${id}-${index}`}
          gradientUnits='userSpaceOnUse'
          r='148'
          {...tip}
        >
          <stop stopColor='currentColor' />
          <stop offset='0.44' stopColor='currentColor' stopOpacity='.85' />
          <stop offset='1' stopColor='currentColor' stopOpacity='0' />
        </radialGradient>
      ))}
      <g filter={`url(#${id}-glow)`} strokeWidth='24'>
        <path d={ARROW} fill='#040307' stroke='#fff' />
        <g fill='none' opacity='0.82'>
          {GLOWING_TIPS.map((_, index) => (
            <path key={index} d={ARROW} stroke={`url(#${id}-${index})`} />
          ))}
        </g>
      </g>
    </svg>
  );
};

type Props = { agent: Agent; at: Point; view: Size };

export const AgentCursor: React.FC<Props> = (props) => {
  const { agent, at, view } = props;
  const { color } = agent.look;
  const label = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    if (!label.current) return;
    const { offsetWidth, offsetHeight } = label.current;
    setSize({ width: offsetWidth, height: offsetHeight });
  }, [agent.name]);

  const room = NAME_OFFSET + EDGE_GAP;
  const flipX = at.x + size.width + room > view.width;
  const flipY = at.y + size.height + room > view.height;

  return (
    <div
      aria-hidden
      className={styles.cursor}
      data-flip-x={flipX ? '' : undefined}
      data-flip-y={flipY ? '' : undefined}
      style={{ translate: `${at.x}px ${at.y}px`, color }}
    >
      <Arrow />
      <span ref={label} className={styles.name} style={{ background: color }}>
        {agent.name}
      </span>
    </div>
  );
};
