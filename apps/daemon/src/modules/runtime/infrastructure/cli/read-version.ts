import { outputForLog, redact } from '../../../../shared/program-output.js';

import type { Executable } from './executable.js';

const VERSION = /\d+\.\d+\.\d+/;

export const readVersion = async (cli: Executable): Promise<string> => {
  const { stdout, stderr } = await cli.run('--version');
  const version = VERSION.exec(stdout)?.[0];
  if (!version)
    throw new Error(
      `${redact(cli.path)} did not tell its version. ${outputForLog(stderr)}`.trim(),
    );

  return version;
};
