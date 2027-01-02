// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  AvatarKind,
  PermissionMode,
  updateAgentSchema,
  type UpdateAgentDto,
} from '@murr/contracts/server/agents';

import { AgentForm } from './agent-form';

vi.mock('../../../shared/i18n', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useMessages: () => (key: string) => key,
}));

const AGENT: UpdateAgentDto = {
  avatar: {
    kind: AvatarKind.Generated,
    shape: 'cercle',
    color: 'bleu',
    expression: 'fier',
  },
  name: 'Ann',
  description: 'Writes code',
  instructions: '',
  runtimeId: null,
  permissionMode: PermissionMode.Ask,
  folders: ['/srv/shop'],
};

const onSubmit = vi.fn(async (_agent: UpdateAgentDto) => {});
let root: Root;

const find = (selector: string, text = ''): HTMLElement => {
  const found = [...document.querySelectorAll<HTMLElement>(selector)].find(
    (it) => it.textContent.includes(text),
  );
  if (!found) throw new Error(`No ${selector} with "${text}"`);
  return found;
};
const click = (selector: string, text?: string) =>
  act(async () => find(selector, text).click());
const chooseAccess = async (name: string) => {
  await click('[role=combobox]');
  await click('[role=option]', name);
};
const typeFolder = (path: string) =>
  act(async () => {
    const input = find('[aria-label=folderPath]');
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, path);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
const save = async () => {
  await click('[type=submit]');
  await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
  return onSubmit.mock.calls[0]![0];
};

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  const form = createElement(AgentForm<UpdateAgentDto>, {
    title: 'Edit',
    submitLabel: 'Save',
    schema: updateAgentSchema,
    defaultValues: AGENT,
    machines: [],
    onSubmit,
    isExisting: true,
  });
  const router = createMemoryRouter([{ path: '*', element: form }]);
  await act(async () => root.render(createElement(RouterProvider, { router })));
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  onSubmit.mockClear();
  vi.unstubAllGlobals();
});

it('leaves out the access that was not touched', async () => {
  const sent = await save();

  expect(sent).toMatchObject({ name: 'Ann' });
  expect(sent).not.toHaveProperty('permissionMode');
  expect(sent).not.toHaveProperty('folders');
});

it('sends the mode that was put back, it may differ on the server', async () => {
  await chooseAccess('accessAuto');
  await click('[role=alertdialog] button', 'accessAutoConfirm');
  await chooseAccess('accessAsk');
  const sent = await save();

  expect(sent.permissionMode).toBe(PermissionMode.Ask);
  expect(sent).not.toHaveProperty('folders');
});

it('sends the folders that were put back', async () => {
  await click('[aria-label=removeFolder]');
  await click('button', 'addFolder');
  await typeFolder('/srv/shop');
  const sent = await save();

  expect(sent.folders).toEqual(['/srv/shop']);
  expect(sent).not.toHaveProperty('permissionMode');
});
