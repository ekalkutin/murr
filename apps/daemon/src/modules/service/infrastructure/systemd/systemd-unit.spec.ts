import { expect, it } from 'vitest';

import { systemdUnit } from './systemd-unit.js';

it('runs the command and restarts it only after a failure', () => {
  const unit = systemdUnit({
    command: ['/usr/bin/node', '/opt/murr.js', 'start'],
    environment: { NO_COLOR: '1' },
  });

  expect(unit).toContain('ExecStart="/usr/bin/node" "/opt/murr.js" "start"\n');
  expect(unit).toContain('Environment="NO_COLOR=1"\n');
  expect(unit).toContain('Restart=on-failure\n');
});

it('escapes characters special to systemd', () => {
  const unit = systemdUnit({
    command: ['/home/a b/50%/$x/"q"'],
    environment: { MURR_HOME: '/50%/$x' },
  });

  expect(unit).toContain(String.raw`ExecStart="/home/a b/50%%/$$x/\"q\""`);
  expect(unit).toContain('Environment="MURR_HOME=/50%%/$x"');
});
