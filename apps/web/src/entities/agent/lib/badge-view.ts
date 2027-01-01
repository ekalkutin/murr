export const BadgeKind = {
  Working: 'working',
  Waiting: 'waiting',
  Unread: 'unread',
} as const;

export type Badge =
  | { kind: typeof BadgeKind.Working }
  | { kind: typeof BadgeKind.Waiting }
  | { kind: typeof BadgeKind.Unread; count: number };

export const BadgePhase = {
  Still: 'still',
  In: 'in',
  Bump: 'bump',
  BumpAgain: 'bump-again',
  Out: 'out',
} as const;
type BadgePhase = (typeof BadgePhase)[keyof typeof BadgePhase];

export type BadgeView = {
  /** What the badge was last asked to show. */
  source: Badge | null;
  /** What it shows, a leaving badge included. */
  shown: Badge | null;
  phase: BadgePhase;
  /** The number that rolls away. */
  oldCount: number | null;
};

export const unreadCount = (badge: Badge | null) =>
  badge?.kind === BadgeKind.Unread ? badge.count : null;

export const sameBadge = (left: Badge | null, right: Badge | null) =>
  left?.kind === right?.kind && unreadCount(left) === unreadCount(right);

export const stillBadge = (badge: Badge | null): BadgeView => ({
  source: badge,
  shown: badge,
  phase: BadgePhase.Still,
  oldCount: null,
});

export const nextBadgeView = (view: BadgeView, next: Badge | null) => {
  const { shown, phase } = view;
  const count = unreadCount(shown);
  const leaving = phase === BadgePhase.Out;

  if (!next)
    return count === null
      ? stillBadge(null)
      : { ...stillBadge(null), shown, phase: BadgePhase.Out };

  if (count !== null && unreadCount(next) !== null && !leaving)
    return {
      ...stillBadge(next),
      oldCount: count,
      phase: phase === BadgePhase.Bump ? BadgePhase.BumpAgain : BadgePhase.Bump,
    };

  if (next.kind === BadgeKind.Working || next.kind === shown?.kind)
    return stillBadge(next);
  return { ...stillBadge(next), phase: BadgePhase.In };
};
