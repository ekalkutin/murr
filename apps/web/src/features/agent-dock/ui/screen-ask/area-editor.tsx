import type React from 'react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';

import { Separator } from '@murr/ui/primitives/separator';

import { useMessages } from '../../../../shared/i18n';
import { DockIcon } from '../../../../shared/ui/dock-icons';
import { clamp } from '../../lib/dock-geometry';
import { drawArea, MarkTool, type Mark } from '../../lib/screen-markup';
import type { Point, Rect } from '../../lib/screen-selection';
import type { Markup } from '../../model/use-markup';
import { RoundButton } from '../round-button';

import styles from './screen-ask.module.css';

const LINE_WEIGHT = 3;

const tools = [
  { tool: MarkTool.Arrow, icon: 'arrow-up' },
  { tool: MarkTool.Box, icon: 'square' },
  { tool: MarkTool.Pen, icon: 'pencil' },
  { tool: MarkTool.Highlight, icon: 'highlighter' },
  { tool: MarkTool.Cover, icon: 'eye-off' },
] as const;

const toolButton = 'size-8 rounded-lg text-muted-foreground';
const separator = 'mx-1 h-4! self-center!';

/** Lines may be straight, filled marks need both sides. */
const isVisible = ({ tool, start, end, line }: Mark) => {
  const wide = start.x !== end.x;
  const tall = start.y !== end.y;
  return tool === MarkTool.Arrow || tool === MarkTool.Pen
    ? wide || tall || line.length > 0
    : wide && tall;
};

type Stroke = { pointerId: number; bounds: DOMRect; mark: Mark };

type Props = {
  picture: ImageBitmap;
  /** In pixels of the picture. */
  area: Rect;
  markup: Markup;
  onDone: () => void;
};

export const AreaEditor: React.FC<Props> = (props) => {
  const { picture, area, markup, onDone } = props;
  const t = useMessages('agentDock');
  const canvas = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<Stroke>(null);

  const paint = () => {
    if (!canvas.current) return;
    const current = stroke.current ? [stroke.current.mark] : [];
    drawArea(canvas.current, picture, area, [...markup.marks, ...current]);
  };
  useLayoutEffect(paint);

  const pointOf = (event: React.PointerEvent, bounds: DOMRect): Point => {
    const x = clamp((event.clientX - bounds.left) / bounds.width, 0, 1);
    const y = clamp((event.clientY - bounds.top) / bounds.height, 0, 1);
    return {
      x: area.x + Math.round(area.width * x),
      y: area.y + Math.round(area.height * y),
    };
  };

  const begin = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (stroke.current || !event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const bounds = event.currentTarget.getBoundingClientRect();
    const start = pointOf(event, bounds);
    const weight = Math.max(2, (area.width / bounds.width) * LINE_WEIGHT);
    stroke.current = {
      pointerId: event.pointerId,
      bounds,
      mark: { tool: markup.tool, start, end: start, line: [], weight },
    };
  };
  const extend = (event: React.PointerEvent) => {
    const current = stroke.current;
    if (current?.pointerId !== event.pointerId) return;
    const { mark, bounds } = current;
    if (mark.tool === MarkTool.Pen) mark.line.push(mark.end);
    mark.end = pointOf(event, bounds);
    paint();
  };
  const finish = (event: React.PointerEvent) => {
    if (stroke.current?.pointerId !== event.pointerId) return;
    extend(event);
    const { mark } = stroke.current;
    stroke.current = null;
    if (isVisible(mark)) markup.add(mark);
    else paint();
  };
  const cancel = () => {
    if (!stroke.current) return;
    stroke.current = null;
    paint();
  };

  const press = useEffectEvent((event: KeyboardEvent) => {
    const typing =
      event.target instanceof Element && event.target.closest('textarea');
    const combined = (event.metaKey || event.ctrlKey) && !event.altKey;
    if (typing || !combined || stroke.current) return;
    const redo =
      event.code === 'KeyY' || (event.code === 'KeyZ' && event.shiftKey);
    if (!redo && event.code !== 'KeyZ') return;
    event.preventDefault();
    if (redo) markup.redo();
    else markup.undo();
  });
  useEffect(() => {
    canvas.current?.focus({ preventScroll: true });
    const listener = (event: KeyboardEvent) => press(event);
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, []);

  return (
    <div className={styles.editor}>
      <div
        role='toolbar'
        aria-label={t('markup')}
        className='flex items-center gap-1'
      >
        {tools.map(({ tool, icon }) => (
          <RoundButton
            key={tool}
            label={t(tool)}
            aria-pressed={markup.tool === tool}
            className={`${toolButton} ${tool === MarkTool.Arrow ? '[&_svg]:rotate-45' : ''} aria-pressed:bg-(--dock-accent)! aria-pressed:text-(--dock-on-accent)!`}
            onClick={() => markup.setTool(tool)}
          >
            <DockIcon name={icon} />
          </RoundButton>
        ))}
        <Separator orientation='vertical' className={separator} />
        <RoundButton
          label={t('undo')}
          disabled={!markup.canUndo}
          className={`${toolButton} disabled:opacity-42`}
          onClick={markup.undo}
        >
          <DockIcon name='undo-2' />
        </RoundButton>
        <RoundButton
          label={t('redo')}
          disabled={!markup.canRedo}
          className={`${toolButton} disabled:opacity-42`}
          onClick={markup.redo}
        >
          <DockIcon name='redo-2' />
        </RoundButton>
        <Separator orientation='vertical' className={separator} />
        <RoundButton label={t('done')} className={toolButton} onClick={onDone}>
          <DockIcon name='check' />
        </RoundButton>
      </div>
      <canvas
        ref={canvas}
        aria-label={t('selectedArea')}
        tabIndex={0}
        className={styles.image}
        style={
          {
            '--crop-ratio': area.width / area.height,
            '--crop-width': `${area.width * 2}px`,
          } as React.CSSProperties
        }
        onPointerDown={begin}
        onPointerMove={extend}
        onPointerUp={finish}
        onPointerCancel={cancel}
      />
    </div>
  );
};
