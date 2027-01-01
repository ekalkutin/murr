import type React from 'react';
import { useId } from 'react';

import { LIQUID_HEIGHT, LIQUID_WIDTH } from '../lib/dock-geometry';
import type { DockScene } from '../lib/dock-scene';

import styles from './agent-dock.module.css';

const canvas = {
  className: styles.canvas,
  width: LIQUID_WIDTH,
  height: LIQUID_HEIGHT,
  'aria-hidden': true,
};

type Props = {
  scene: DockScene;
  onHandlePress: (event: React.PointerEvent<SVGPathElement>) => void;
};

/** The shapes of the dock. The filter melts those that touch into one. */
export const DockLiquid: React.FC<Props> = (props) => {
  const { scene, onHandlePress } = props;
  const { refs } = scene;
  const filterId = useId();

  return (
    <>
      <svg aria-hidden width='0' height='0' className='absolute'>
        <filter
          id={filterId}
          x='-20%'
          y='-20%'
          width='140%'
          height='140%'
          colorInterpolationFilters='sRGB'
        >
          <feGaussianBlur in='SourceGraphic' stdDeviation='9' result='blur' />
          <feColorMatrix
            in='blur'
            values='1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -11'
          />
        </filter>
      </svg>
      <div
        ref={refs.liquid}
        aria-hidden
        className={styles.liquid}
        style={{ filter: `url(#${filterId})` }}
      >
        <svg {...canvas}>
          <path ref={refs.body} />
          <path ref={refs.neck} />
        </svg>
        <div ref={refs.panelBody} className={styles.panelBody} />
        <div ref={refs.drop} className={styles.drop} />
      </div>
      <svg {...canvas}>
        <path ref={refs.bodyEdge} />
        <rect ref={refs.panelEdge} />
      </svg>
      <svg {...canvas} className={`${styles.canvas} ${styles.grip}`}>
        <path ref={refs.handle} className={styles.handle} />
        <path
          ref={refs.handleHit}
          className={styles.handleHit}
          onPointerDown={onHandlePress}
        />
      </svg>
    </>
  );
};
