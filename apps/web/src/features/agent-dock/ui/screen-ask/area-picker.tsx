import type React from 'react';
import { useEffect, useEffectEvent, useRef } from 'react';

import type { Agent } from '../../../../entities/agent';
import { useMessages } from '../../../../shared/i18n';
import { DockIcon } from '../../../../shared/ui/dock-icons';
import { clamp } from '../../lib/dock-geometry';
import {
  gripAt,
  growRect,
  shiftRect,
  type Point,
  type Rect,
  type Size,
} from '../../lib/screen-selection';
import { useAreaSelection } from '../../model/use-area-selection';
import { RoundButton } from '../round-button';

import { AgentCursor } from './agent-cursor';
import styles from './screen-ask.module.css';

const HINT_TOP = 22;
const HINT_HALF = { width: 210, height: 22 };
const HINT_MARGIN = 22;
const SIZE_MARGIN = 60;

const sizePosition = ({ x, y, width, height }: Rect, view: Size) => {
  const center = clamp(x + width / 2, SIZE_MARGIN, view.width - SIZE_MARGIN);
  const below = Math.min(height + 12, view.height - y - 32);
  return { left: center - x, top: y >= 40 ? -36 : below };
};

const nearHint = (pointer: Point | null, view: Size) =>
  pointer !== null &&
  Math.abs(pointer.y - HINT_TOP - HINT_HALF.height) <
    HINT_HALF.height + HINT_MARGIN &&
  Math.abs(pointer.x - view.width / 2) < HINT_HALF.width;

const arrowStep = ({ key }: KeyboardEvent): Point => ({
  x: Number(key === 'ArrowRight') - Number(key === 'ArrowLeft'),
  y: Number(key === 'ArrowDown') - Number(key === 'ArrowUp'),
});

type Props = {
  agent: Agent;
  view: Size;
  selection: Rect | null;
  targetAt: (point: Point) => Rect | null;
  onSelect: (selection: Rect) => void;
  onDraggingChange: (dragging: boolean) => void;
  onClose: () => void;
};

/** The layer over the picture where the user picks an area. */
export const AreaPicker: React.FC<Props> = (props) => {
  const { agent, view, selection, targetAt } = props;
  const { onSelect, onDraggingChange, onClose } = props;
  const t = useMessages('agentDock');
  const surface = useRef<HTMLDivElement>(null);
  const area = useAreaSelection({
    view,
    selection,
    targetAt,
    onSelect,
    onDraggingChange,
  });
  const { pointer, dragged, highlighted } = area;
  const locked = selection !== null || dragged !== null;
  const dragging = dragged !== null;

  const press = useEffectEvent((event: KeyboardEvent) => {
    const elsewhere =
      event.target !== document.body && event.target !== surface.current;
    if (event.defaultPrevented || dragging || elsewhere) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      if (highlighted) onSelect(highlighted);
      return;
    }
    const by = arrowStep(event);
    if (by.x === 0 && by.y === 0) return;
    event.preventDefault();
    const scale = (step: number) => ({ x: by.x * step, y: by.y * step });
    if (selection) {
      const change = event.shiftKey ? growRect : shiftRect;
      onSelect(change(selection, scale(event.altKey ? 10 : 1), view));
      return;
    }
    const step = scale(event.shiftKey ? 16 : 4);
    const from = pointer ?? { x: view.width / 2, y: view.height / 2 };
    area.setPointer({
      x: clamp(from.x + step.x, 0, view.width - 1),
      y: clamp(from.y + step.y, 0, view.height - 1),
    });
  });
  useEffect(() => {
    surface.current?.focus();
    const listener = (event: KeyboardEvent) => press(event);
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, []);

  const grip = selection && pointer && gripAt(selection, pointer);
  const cursor = locked ? (grip?.cursor ?? 'crosshair') : 'none';

  return (
    <>
      <div
        ref={surface}
        role='application'
        aria-label={t('askScreen')}
        tabIndex={0}
        style={{ cursor }}
        className={`${styles.surface} absolute inset-0 touch-none overflow-hidden outline-none!`}
        {...area.listeners}
      >
        {highlighted && (
          <div
            className={styles.frame}
            data-locked={locked ? '' : undefined}
            style={{
              transform: `translate3d(${highlighted.x}px, ${highlighted.y}px, 0)`,
              width: highlighted.width,
              height: highlighted.height,
            }}
          >
            {locked && (
              <>
                <i />
                <i />
                <i />
                <i />
              </>
            )}
            {dragged && (
              <span
                style={sizePosition(dragged, view)}
                className='absolute w-max -translate-x-1/2 rounded-full bg-(--dock-glass) px-2 py-1 text-[13px] font-medium tabular-nums'
              >
                {t('size', { width: dragged.width, height: dragged.height })}
              </span>
            )}
          </div>
        )}
        {!locked && pointer && (
          <AgentCursor agent={agent} at={pointer} view={view} />
        )}
      </div>
      {!locked && (
        <div
          data-near={nearHint(pointer, view) ? '' : undefined}
          style={{ top: HINT_TOP }}
          className={`${styles.hint} pointer-events-none absolute left-1/2 flex w-max max-w-[calc(100vw-32px)] -translate-x-1/2 items-center gap-2 rounded-full bg-(--dock-glass) p-1.5 pl-4 text-[13px] font-medium backdrop-blur-lg`}
        >
          <DockIcon name='scan' className='size-4 text-(--dock-accent)' />
          {t('selectArea')}
          <RoundButton
            label={t('close')}
            className='pointer-events-auto size-7 [&_svg]:size-3.5!'
            onClick={onClose}
          >
            <DockIcon name='x' />
          </RoundButton>
        </div>
      )}
    </>
  );
};
