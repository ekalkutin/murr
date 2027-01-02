import {
  CODEX_UPDATE_COMMAND_SINCE,
  RuntimeKind,
} from '@murr/contracts/server/machines';

type RuntimeCommands = {
  installCommand: string;
  updateCommand: string;
  /** The first version that has the command, missing if all have it. */
  updateCommandSince?: string;
  signInCommand: string;
};

export const RUNTIME_COMMANDS: Record<RuntimeKind, RuntimeCommands> = {
  [RuntimeKind.ClaudeCode]: {
    installCommand: 'curl -fsSL https://claude.ai/install.sh | bash',
    updateCommand: 'claude update',
    signInCommand: 'claude auth login',
  },
  [RuntimeKind.Codex]: {
    installCommand: 'curl -fsSL https://chatgpt.com/codex/install.sh | sh',
    updateCommand: 'codex update',
    updateCommandSince: CODEX_UPDATE_COMMAND_SINCE,
    signInCommand: 'codex login',
  },
};

/** The installer updates too, and it works with every version. */
export const updateCommandFor = (
  kind: RuntimeKind,
  version: string | null,
): string => {
  const { installCommand, updateCommand, updateCommandSince } =
    RUNTIME_COMMANDS[kind];
  if (!updateCommandSince) return updateCommand;

  const hasUpdateCommand =
    version !== null &&
    version.localeCompare(updateCommandSince, undefined, { numeric: true }) >=
      0;

  return hasUpdateCommand ? updateCommand : installCommand;
};
