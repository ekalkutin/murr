import type React from 'react';
import { useEffect, useRef, useState } from 'react';

import type { DockScene } from '../lib/dock-scene';
import { startSeatDrag } from '../lib/seat-drag';

type Options = {
  scene: DockScene;
  onStart: () => void;
  onReordered: (seats: string[]) => void;
};

export const useSeatDrag = (options: Options) => {
  const { scene, onStart, onReordered } = options;
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const cancel = useRef<() => void>(null);
  const clickFollowsDrag = useRef(false);

  useEffect(() => () => cancel.current?.(), []);

  return {
    draggedId,
    press: (id: string, event: React.PointerEvent<HTMLElement>) => {
      clickFollowsDrag.current = false;
      if (event.button !== 0 || !scene.canDrag(id)) return;
      cancel.current = startSeatDrag(scene, id, event, {
        onStart: () => {
          clickFollowsDrag.current = true;
          setDraggedId(id);
          onStart();
        },
        onEnd: (order) => {
          setDraggedId(null);
          if (order) onReordered(order);
        },
      });
    },
    /** The browser sends a click after a drag, it must not open the chat. */
    takeClick: () => {
      const dragged = clickFollowsDrag.current;
      clickFollowsDrag.current = false;
      return dragged;
    },
  };
};
