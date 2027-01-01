import { useEffect, useEffectEvent, useState } from 'react';

const SHOWN = 3;
const LIFE_MS = 8000;
const LEAVE_MS = 300;
const LOOK_GRACE_MS = 600;
const CLOCK_STEP_MS = 100;

/** Finished replies leave by themselves, but not while someone looks. */
export const useShelf = <Item extends { messageId: string }>(
  items: Item[],
  onExpired: (messageId: string) => void,
) => {
  const [ages, setAges] = useState<Record<string, number>>({});
  const [looking, setLooking] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const empty = items.length === 0;
  if (empty && expanded) setExpanded(false);

  const tick = useEffectEvent(() => {
    const next: Record<string, number> = {};
    for (const { messageId } of items) {
      const age = (ages[messageId] ?? 0) + CLOCK_STEP_MS;
      if (age < LIFE_MS + LEAVE_MS) next[messageId] = age;
      else onExpired(messageId);
    }
    setAges(next);
  });
  useEffect(() => {
    if (empty || looking) return;
    const timer = window.setInterval(() => tick(), CLOCK_STEP_MS);
    return () => window.clearInterval(timer);
  }, [empty, looking]);

  const shown = expanded ? items : items.slice(-SHOWN);

  return {
    shown,
    folded: items.length - shown.length,
    expand: () => setExpanded(true),
    isLeaving: (messageId: string) =>
      !looking && (ages[messageId] ?? 0) >= LIFE_MS,
    setLooking,
  };
};

/** Calls back when the pointer comes to the dock or has been away a while. */
export const useLook = (
  isTarget: (target: Element) => boolean,
  onLook: (looking: boolean) => void,
) => {
  const look = useEffectEvent(onLook);
  const check = useEffectEvent(isTarget);

  useEffect(() => {
    let looking = false;
    let grace = 0;
    const update = (next: boolean) => {
      window.clearTimeout(grace);
      if (next) {
        if (!looking) look(true);
        looking = true;
        return;
      }
      if (!looking) return;
      grace = window.setTimeout(() => {
        looking = false;
        look(false);
      }, LOOK_GRACE_MS);
    };
    const move = ({ target }: PointerEvent) =>
      update(target instanceof Element && check(target));
    const leave = () => update(false);

    window.addEventListener('pointermove', move);
    document.documentElement.addEventListener('pointerleave', leave);
    return () => {
      window.clearTimeout(grace);
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, []);
};
