import type { CreateElicitationRequest } from '@agentclientprotocol/sdk/experimental/v2';
import { expect, it } from 'vitest';

import { questionsSchema } from '@murr/contracts/daemon/chats';

import { readElicitationForm } from './elicitation-form.js';

const request = (properties: object) =>
  ({
    mode: 'form',
    sessionId: 'session',
    message: 'Choose',
    requestedSchema: { type: 'object', properties },
  }) as CreateElicitationRequest;

it('reads several questions of different kinds', () => {
  const form = readElicitationForm(
    request({
      areas: {
        type: 'array',
        title: 'Areas',
        description: 'What should I check?',
        items: { anyOf: [{ const: 'web', title: 'Web' }] },
      },
      areas_custom: { type: 'string' },
      count: { type: 'integer', title: 'How many?' },
      force: { type: 'boolean', description: 'Overwrite?' },
      color: { type: 'string', enum: ['red', 'blue'] },
    }),
  )!;

  expect(() => questionsSchema.parse(form.questions)).not.toThrow();
  expect(form.questions).toMatchObject([
    {
      id: 'areas',
      header: 'Areas',
      text: 'What should I check?',
      multiSelect: true,
      allowsOwnAnswer: true,
    },
    { id: 'count', header: null, text: 'How many?', options: [] },
    { id: 'force', options: [{ label: 'Yes' }, { label: 'No' }] },
    { id: 'color', text: 'color', allowsOwnAnswer: false },
  ]);
  expect(
    form.toResponse([
      { questionId: 'areas', selected: ['Web'], text: 'and daemon' },
      { questionId: 'count', selected: [], text: '3' },
      { questionId: 'force', selected: ['No'], text: null },
    ]),
  ).toEqual({
    action: 'accept',
    content: {
      areas: ['web'],
      areas_custom: 'and daemon',
      count: 3,
      force: false,
    },
  });
});

it('tells options with the same title apart', () => {
  const form = readElicitationForm(
    request({
      key: {
        type: 'string',
        oneOf: [
          { const: 'a', title: 'Same' },
          { const: 'b', title: 'Same' },
        ],
      },
    }),
  )!;

  expect(form.questions[0]?.options.map(({ label }) => label)).toEqual([
    'a',
    'b',
  ]);
});

it.each([
  ['a link', { mode: 'url', message: 'Open', url: 'https://example.com' }],
  ['nothing to answer', request({})],
  ['a field of an unknown kind', request({ key: { type: '_date-range' } })],
])('does not show %s', (_, unknown) => {
  expect(readElicitationForm(unknown as CreateElicitationRequest)).toBeNull();
});
