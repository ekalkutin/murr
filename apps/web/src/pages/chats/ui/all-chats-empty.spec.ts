// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { AvatarKind } from '@murr/contracts/server/agents';

import { AllChatsSampleBoard } from './all-chats-empty';

vi.mock('../../../shared/i18n', () => ({
  useMessages: () => (key: string) => key,
}));

const STEP_MS = 2400;
const AGENT = {
  id: 'agent',
  mainChatId: 'chat',
  name: 'Agent',
  description: '',
  avatar: {
    kind: AvatarKind.Generated,
    shape: 'cercle',
    color: 'bleu',
    expression: 'fier',
  },
  machine: null,
} as const;

let root: Root;
let container: HTMLElement;
let isReduced: boolean;
const animate = vi.fn(() => ({ cancel: () => {} }));

const show = () =>
  act(() =>
    root.render(createElement(AllChatsSampleBoard, { agents: [AGENT] })),
  );
const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));
/** The title and the status of every sample, without the text that leaves. */
const samples = () =>
  [...container.querySelectorAll('.grid')].map((row) =>
    [...row.querySelectorAll('span')]
      .filter((span) => !span.childElementCount && !span.ariaHidden)
      .map((span) => span.textContent)
      .filter(Boolean),
  );

const FIRST = [
  ['sampleCall', 'sampleQueued'],
  ['samplePapers', 'samplePapersProgress'],
  ['sampleHiring', 'statusAnswered'],
];
const SECOND = [
  ['sampleVenues', 'sampleQueued'],
  ['sampleCall', 'sampleCallProgress'],
  ['samplePapers', 'statusAnswered'],
];

beforeEach(() => {
  vi.useFakeTimers();
  isReduced = false;
  animate.mockClear();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({
    matches: isReduced,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
    },
  );
  HTMLElement.prototype.animate = animate as never;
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

it('moves every sample on and lets the answered one go', () => {
  show();
  expect(samples()).toEqual(FIRST);
  expect(animate).not.toHaveBeenCalled();
  pass(STEP_MS);
  expect(samples()).toEqual(SECOND);
  expect(animate).toHaveBeenCalledTimes(2);
});

it('waits while nobody looks and then starts the step over', () => {
  show();
  pass(STEP_MS - 100);
  act(() => window.dispatchEvent(new Event('blur')));
  pass(5 * STEP_MS);
  expect(samples()).toEqual(FIRST);
  act(() => window.dispatchEvent(new Event('focus')));
  pass(STEP_MS - 100);
  expect(samples()).toEqual(FIRST);
  pass(100);
  expect(samples()).toEqual(SECOND);
});

it('stands still with reduced motion', () => {
  isReduced = true;
  show();
  pass(5 * STEP_MS);
  expect(samples()).toEqual(FIRST);
});
