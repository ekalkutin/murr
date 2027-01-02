import type { Executable } from './executable.js';

const VERSION = /\d+\.\d+\.\d+/;

export const readVersion = async (cli: Executable): Promise<string> => {
  const { stdout, stderr } = await cli.run('--version');
  const version = VERSION.exec(stdout)?.[0];
  if (!version)
    throw new Error(`${cli.path} did not tell its version. ${stderr}`.trim());

  return version;
};
