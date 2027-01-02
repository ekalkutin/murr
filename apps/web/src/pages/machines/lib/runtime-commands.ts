import { RuntimeKind } from '@murr/contracts/server/machines';

type RuntimeCommands = {
  installCommand: string;
  updateCommand: string;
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
    signInCommand: 'codex login',
  },
};
