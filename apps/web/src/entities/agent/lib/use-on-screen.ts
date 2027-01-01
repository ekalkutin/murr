import { useEffect, useState, type RefObject } from 'react';

export const useOnScreen = (ref: RefObject<Element | null>) => {
  const [onScreen, setOnScreen] = useState(true);

  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver((entries) => {
      const latest = entries.at(-1);
      if (latest) setOnScreen(latest.isIntersecting);
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref]);

  return onScreen;
};
