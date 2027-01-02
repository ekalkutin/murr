// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';

import { LinkProblem } from '@murr/link/client';

import { RetryButton } from './retry-button';

vi.mock('../../../shared/i18n', () => ({
  useMessages: () => (key: string) => key,
}));

it.each([
  [LinkProblem.ClientOutdated, 'reload'],
  [LinkProblem.ChannelLost, 'retry'],
] as const)('after %s offers to %s', async (problem, label) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const reload = vi.fn();
  vi.stubGlobal('location', { reload });
  const onRetry = vi.fn();
  const container = document.createElement('div');
  await act(async () =>
    createRoot(container).render(
      createElement(RetryButton, { failure: { problem }, onRetry }),
    ),
  );

  const button = container.querySelector('button')!;
  await act(async () => button.click());

  expect(button.textContent).toBe(label);
  expect(reload).toHaveBeenCalledTimes(label === 'reload' ? 1 : 0);
  expect(onRetry).toHaveBeenCalledTimes(label === 'retry' ? 1 : 0);
});
