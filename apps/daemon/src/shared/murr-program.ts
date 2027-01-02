type Program = Readonly<{ command: string; args: string[] }>;

/** Как запустить команду этой же версии Murr в отдельном процессе. */
export const murrProgram = (...args: string[]): Program => ({
  command: process.execPath,
  args: [process.argv[1]!, ...args],
});
