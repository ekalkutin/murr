import type { Root } from 'hast';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { MarkdownParser } from './markdown-parser';
import type { MarkdownWorkerMessage } from './markdown-worker';

const TREE: Root = { type: 'root', children: [] };

const createWorker = () => {
  const worker = {
    onmessage: null as
      ((event: MessageEvent<MarkdownWorkerMessage>) => void) | null,
    onerror: null as ((event: ErrorEvent) => void) | null,
    postMessage: vi.fn(),
    terminate: vi.fn(),
  };
  const say = (data: MarkdownWorkerMessage) =>
    worker.onmessage?.({ data } as MessageEvent<MarkdownWorkerMessage>);
  return Object.assign(worker, { say });
};

const setUp = () => {
  const workers: ReturnType<typeof createWorker>[] = [];
  const parser = new MarkdownParser(() => {
    const worker = createWorker();
    workers.push(worker);
    return worker;
  });
  return { parser, workers };
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it('parses one text after another and remembers the trees', () => {
  const { parser, workers } = setUp();
  const first = vi.fn();
  const second = vi.fn();
  parser.parse('a', first);
  parser.parse('b', second);
  // However long the worker downloads.
  vi.advanceTimersByTime(60_000);
  workers[0]!.say({ isReady: true });
  expect(workers[0]!.postMessage.mock.calls).toEqual([['a']]);
  workers[0]!.say({ tree: TREE });
  workers[0]!.say({ tree: null });
  expect(first).toHaveBeenCalledWith(TREE);
  expect(second).toHaveBeenCalledWith(null);
  expect(parser.find('a')).toBe(TREE);
  expect(parser.find('b')).toBeNull();
  expect(parser.find('c')).toBeUndefined();
});

it('leaves a text plain when it takes too long and goes on', () => {
  const { parser, workers } = setUp();
  const heavy = vi.fn();
  const usual = vi.fn();
  parser.parse('heavy', heavy);
  workers[0]!.say({ isReady: true });
  parser.parse('usual', usual);
  vi.advanceTimersByTime(2000);
  expect(workers[0]!.terminate).toHaveBeenCalled();
  expect(heavy).toHaveBeenCalledWith(null);

  workers[1]!.say({ isReady: true });
  workers[1]!.say({ tree: TREE });
  expect(usual).toHaveBeenCalledWith(TREE);
});

it('skips a text that has changed before its turn', () => {
  const { parser, workers } = setUp();
  parser.parse('a', () => {});
  const takeBack = parser.parse('b', () => {});
  parser.parse('c', () => {});
  takeBack();
  workers[0]!.say({ isReady: true });
  workers[0]!.say({ tree: TREE });
  expect(workers[0]!.postMessage.mock.calls).toEqual([['a'], ['c']]);
});

it('leaves texts plain when the worker does not start', () => {
  const { parser, workers } = setUp();
  const parsed = vi.fn();
  parser.parse('a', parsed);
  workers[0]!.onerror?.({} as ErrorEvent);
  expect(parsed).toHaveBeenCalledWith(null);
});
