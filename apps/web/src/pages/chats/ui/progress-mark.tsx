import type React from 'react';

export const Progress = {
  Pending: 'pending',
  Active: 'active',
  Done: 'done',
  Stopped: 'stopped',
  Failed: 'failed',
} as const;
export type Progress = (typeof Progress)[keyof typeof Progress];

const RING = { cx: 8, cy: 8, r: 7.25, strokeWidth: 1.5 };
const CHECK = 'M4.8 8.4 7.04 10.8 11.52 6';
const CROSS = 'M5.6 5.6 10.4 10.4M10.4 5.6 5.6 10.4';

type Props = {
  progress: Progress;
};

/** Only decoration: the status is always next to it in words. */
export const ProgressMark: React.FC<Props> = (props) => {
  const { progress } = props;

  const renderMark = () => {
    switch (progress) {
      case Progress.Pending:
        return (
          <circle
            {...RING}
            strokeDasharray='1.2 2'
            className='stroke-muted-foreground'
          />
        );
      case Progress.Active:
        return (
          <g className='origin-center animate-spin motion-reduce:animate-none'>
            <circle {...RING} className='stroke-foreground/20' />
            <circle
              {...RING}
              strokeDasharray='12 100'
              strokeLinecap='round'
              className='stroke-foreground'
            />
          </g>
        );
      case Progress.Done:
      case Progress.Stopped:
      case Progress.Failed:
        return (
          <g
            className={
              progress === Progress.Failed
                ? 'fill-destructive'
                : 'fill-dim-foreground'
            }
          >
            <circle cx={8} cy={8} r={8} />
            <path
              d={progress === Progress.Done ? CHECK : CROSS}
              fill='none'
              strokeWidth={1.75}
              strokeLinecap='round'
              strokeLinejoin='round'
              className='stroke-background'
            />
          </g>
        );
    }
  };

  return (
    <svg
      aria-hidden
      viewBox='0 0 16 16'
      fill='none'
      className='size-3.5 shrink-0 overflow-visible'
    >
      {renderMark()}
    </svg>
  );
};
