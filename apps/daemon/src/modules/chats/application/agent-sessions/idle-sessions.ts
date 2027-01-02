import { RuntimeKind } from '@murr/contracts/server/machines';

export type IdleSession = Readonly<{
  runtimeKind: RuntimeKind;
  idleMs: number;
  close: () => void;
}>;

const MINUTE_MS = 60_000;
/**
 * Claude с подпиской час помнит начало переписки, и пока помнит, новое сообщение
 * в открытой сессии обходится дешевле.
 */
const IDLE_LIMITS_MS: Record<RuntimeKind, number> = {
  [RuntimeKind.ClaudeCode]: 55 * MINUTE_MS,
  [RuntimeKind.Codex]: 15 * MINUTE_MS,
};
const MAX_IDLE_SESSIONS = 4;
/** После фоновой работы агент сам начинает run, но не сразу. */
const QUIET_MS = MINUTE_MS;

/** Какие сессии закрыть: каждая занимает больше ста мегабайт памяти. */
export const findExcessive = (
  sessions: readonly IdleSession[],
): IdleSession[] =>
  Object.values(RuntimeKind).flatMap((kind) => {
    const idle = sessions
      .filter(
        ({ runtimeKind, idleMs }) => runtimeKind === kind && idleMs >= QUIET_MS,
      )
      .toSorted((a, b) => a.idleMs - b.idleMs);
    return idle.filter(
      ({ idleMs }, index) =>
        index >= MAX_IDLE_SESSIONS || idleMs >= IDLE_LIMITS_MS[kind],
    );
  });
