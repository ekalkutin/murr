import type React from 'react';
import { useRef, useState } from 'react';

import { clamp } from '../lib/dock-geometry';
import {
  covers,
  gripAt,
  MIN_SELECTION,
  rectBetween,
  shiftRect,
  type Point,
  type Rect,
  type Size,
} from '../lib/screen-selection';

const DRAG_DISTANCE = 4;

type Options = {
  view: Size;
  selection: Rect | null;
  targetAt: (point: Point) => Rect | null;
  onSelect: (selection: Rect) => void;
  onDraggingChange: (dragging: boolean) => void;
};

type Drag = {
  pointerId: number;
  start: Point;
  /** The corner that stays in place, null while the area moves. */
  anchor: Point | null;
};

/** Selects an area by a click on a highlight or by a drag. */
export const useAreaSelection = (options: Options) => {
  const { view, selection, targetAt, onSelect, onDraggingChange } = options;
  const [pointer, setPointer] = useState<Point | null>(null);
  const [dragged, setDragged] = useState<Rect | null>(null);
  const drag = useRef<Drag>(null);

  const changeDragged = (next: Rect | null) => {
    const dragging = next !== null;
    if (dragging !== (dragged !== null)) onDraggingChange(dragging);
    setDragged(next);
  };

  const pointOf = (event: React.PointerEvent): Point => {
    const box = event.currentTarget.getBoundingClientRect();
    return {
      x: clamp(Math.round(event.clientX - box.left), 0, view.width),
      y: clamp(Math.round(event.clientY - box.top), 0, view.height),
    };
  };

  const draggedTo = ({ start, anchor }: Drag, point: Point) => {
    const by = { x: point.x - start.x, y: point.y - start.y };
    if (!dragged && Math.hypot(by.x, by.y) < DRAG_DISTANCE) return null;
    return selection && !anchor
      ? shiftRect(selection, by, view)
      : rectBetween(anchor ?? start, point);
  };

  const cancel = () => {
    drag.current = null;
    changeDragged(null);
  };

  return {
    pointer,
    setPointer,
    dragged,
    highlighted: dragged ?? selection ?? (pointer && targetAt(pointer)),
    listeners: {
      onPointerDown: (event: React.PointerEvent) => {
        if (drag.current || !event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const start = pointOf(event);
        const grip = selection && gripAt(selection, start);
        setPointer(start);
        drag.current = {
          pointerId: event.pointerId,
          start,
          anchor: grip ? grip.anchor : start,
        };
      },
      onPointerMove: (event: React.PointerEvent) => {
        const point = pointOf(event);
        if (!drag.current) setPointer(point);
        else if (event.pointerId === drag.current.pointerId)
          changeDragged(draggedTo(drag.current, point));
      },
      onPointerUp: (event: React.PointerEvent) => {
        const current = drag.current;
        if (current?.pointerId !== event.pointerId) return;
        const point = pointOf(event);
        const kept =
          selection &&
          (gripAt(selection, current.start) || covers(selection, current.start))
            ? selection
            : targetAt(current.start);
        const next = draggedTo(current, point) ?? kept;
        setPointer(point);
        cancel();
        if (next && next.width >= MIN_SELECTION && next.height >= MIN_SELECTION)
          onSelect(next);
      },
      onPointerCancel: cancel,
    },
  };
};
