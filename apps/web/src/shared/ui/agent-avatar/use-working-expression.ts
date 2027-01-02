import type { ExpressionId } from 'bloub-react';
import { useEffect, useState } from 'react';

import { nextWorkingExpression } from './avatar-face';

const MIN_MS = 700;
const MAX_MS = 3200;

/** A new face every few seconds. Keeps the last one while it does not change. */
export const useWorkingExpression = (isChanging: boolean): ExpressionId => {
  const [expression, setExpression] = useState(() =>
    nextWorkingExpression(null),
  );

  useEffect(() => {
    if (!isChanging) return;
    const timer = setTimeout(
      () => setExpression(nextWorkingExpression(expression)),
      MIN_MS + Math.random() * (MAX_MS - MIN_MS),
    );
    return () => clearTimeout(timer);
  }, [isChanging, expression]);

  return expression;
};
