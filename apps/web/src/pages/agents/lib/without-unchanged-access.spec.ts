import { expect, it } from 'vitest';

import {
  PermissionMode,
  type UpdateAgentDto,
} from '@murr/contracts/server/agents';

import { withoutUnchangedAccess } from './without-unchanged-access';

const former = {
  name: 'Ann',
  permissionMode: PermissionMode.Auto,
  folders: ['/srv/shop'],
} as UpdateAgentDto;

it('leaves out the access that the form did not change', () => {
  const sent = withoutUnchangedAccess({ ...former, name: 'Bob' }, former);

  expect(sent).toEqual({ name: 'Bob' });
});

it.each([
  [{ permissionMode: PermissionMode.Ask }],
  [{ folders: [] }],
  [{ folders: ['/srv/shop', '/srv/data'] }],
])('sends only what has changed in %j', (change) => {
  const sent = withoutUnchangedAccess({ ...former, ...change }, former);

  expect(sent).toEqual({ name: 'Ann', ...change });
});
