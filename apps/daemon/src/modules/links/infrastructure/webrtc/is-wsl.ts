import { release } from 'node:os';

export const isWsl = (): boolean => /microsoft/i.test(release());
