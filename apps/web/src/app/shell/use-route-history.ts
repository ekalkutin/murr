import { useState } from 'react';
import {
  NavigationType,
  useLocation,
  useNavigate,
  useNavigationType,
} from 'react-router';

type Visits = {
  keys: string[];
  index: number;
};

const visit = (
  { keys, index }: Visits,
  key: string,
  type: NavigationType,
): Visits => {
  switch (type) {
    case NavigationType.Push:
      return { keys: [...keys.slice(0, index + 1), key], index: index + 1 };
    case NavigationType.Replace:
      return { keys: keys.with(index, key), index };
    case NavigationType.Pop: {
      const known = keys.indexOf(key);
      return known === -1 ? { keys: [key], index: 0 } : { keys, index: known };
    }
  }
};

/** Electron keeps routes in memory, so the browser history knows nothing about them. */
export const useRouteHistory = () => {
  const { key } = useLocation();
  const type = useNavigationType();
  const navigate = useNavigate();
  const [visits, setVisits] = useState<Visits>({ keys: [key], index: 0 });

  if (visits.keys[visits.index] !== key) setVisits(visit(visits, key, type));

  return {
    canGoBack: visits.index > 0,
    canGoForward: visits.index < visits.keys.length - 1,
    goBack: () => void navigate(-1),
    goForward: () => void navigate(1),
  };
};
