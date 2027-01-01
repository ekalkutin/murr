import { useState } from 'react';

import { MarkTool, type Mark } from '../lib/screen-markup';

const empty: { marks: Mark[]; undone: Mark[] } = { marks: [], undone: [] };

export const useMarkup = () => {
  const [tool, setTool] = useState<MarkTool>(MarkTool.Arrow);
  const [{ marks, undone }, setHistory] = useState(empty);

  return {
    tool,
    setTool,
    marks,
    canUndo: marks.length > 0,
    canRedo: undone.length > 0,
    add: (mark: Mark) => setHistory({ marks: [...marks, mark], undone: [] }),
    undo: () => {
      const last = marks.at(-1);
      if (last)
        setHistory({ marks: marks.slice(0, -1), undone: [...undone, last] });
    },
    redo: () => {
      const last = undone.at(-1);
      if (last)
        setHistory({ marks: [...marks, last], undone: undone.slice(0, -1) });
    },
    clear: () => setHistory(empty),
  };
};

export type Markup = ReturnType<typeof useMarkup>;
