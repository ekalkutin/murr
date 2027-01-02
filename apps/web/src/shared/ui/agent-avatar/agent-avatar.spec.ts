// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { AvatarKind } from '@murr/contracts/server/agents';

import { AgentAvatar } from './agent-avatar';
import { AvatarMood, AvatarMotion } from './avatar-face';

const SECOND_MS = 1000;
const SCREEN_FPS = 60;
const AVATAR = {
  kind: AvatarKind.Generated,
  shape: 'cercle',
  color: 'bleu',
  expression: 'fier',
} as const;

let root: Root;
let container: HTMLElement;

const show = (mood: AvatarMood) =>
  act(() =>
    root.render(
      createElement(AgentAvatar, {
        avatar: AVATAR,
        mood,
        motion: AvatarMotion.Lively,
      }),
    ),
  );

const drawing = () => container.querySelector('svg')!.innerHTML;

const nextFrame = () => act(() => vi.advanceTimersToNextFrame());

/** How many times the drawing changes. */
const countFrames = (ms: number): number => {
  let frames = 0;
  let previous = drawing();
  for (let frame = 0; frame < (ms / SECOND_MS) * SCREEN_FPS; frame++) {
    nextFrame();
    if (drawing() !== previous) frames++;
    previous = drawing();
  }
  return frames;
};

beforeEach(() => {
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'performance',
      'requestAnimationFrame',
      'cancelAnimationFrame',
    ],
  });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private onChange: IntersectionObserverCallback) {}
      observe(target: Element) {
        const entry = { target, isIntersecting: true };
        this.onChange([entry as IntersectionObserverEntry], this as never);
      }
      unobserve() {}
    },
  );
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('draws a working agent at most 30 times a second', () => {
  show(AvatarMood.Working);
  nextFrame();
  const frames = countFrames(2 * SECOND_MS);
  expect(frames).toBeGreaterThan(50);
  expect(frames).toBeLessThanOrEqual(61);
});

it('stops within a second after the work has failed', () => {
  // Blinks come at different moments of these.
  for (let attempt = 0; attempt < 20; attempt++) {
    show(AvatarMood.Working);
    countFrames(SECOND_MS + attempt * 170);
    show(AvatarMood.Failed);
    expect(countFrames(SECOND_MS)).toBeGreaterThan(0);
    expect(countFrames(SECOND_MS)).toBe(0);
    expect(vi.getTimerCount()).toBeLessThanOrEqual(1);
  }
});

it('goes on after a pause from where it has stopped', () => {
  show(AvatarMood.Working);
  countFrames(SECOND_MS);
  show(AvatarMood.Failed);
  countFrames(2 * SECOND_MS);
  const stopped = drawing();
  show(AvatarMood.Working);
  nextFrame();
  expect(drawing()).toBe(stopped);
  expect(countFrames(SECOND_MS)).toBeGreaterThan(0);
});
