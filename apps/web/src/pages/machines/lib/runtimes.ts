import { RuntimeKind } from '@murr/contracts/server/machines';

type Runtime = {
  name: string;
  installCommand: string;
  updateCommand: string;
  signInCommand: string;
};

export const RUNTIMES: Record<RuntimeKind, Runtime> = {
  [RuntimeKind.ClaudeCode]: {
    name: 'Claude Code',
    installCommand: 'curl -fsSL https://claude.ai/install.sh | bash',
    updateCommand: 'claude update',
    signInCommand: 'claude auth login',
  },
  [RuntimeKind.Codex]: {
    name: 'Codex',
    installCommand: 'curl -fsSL https://chatgpt.com/codex/install.sh | sh',
    updateCommand: 'codex update',
    signInCommand: 'codex login',
  },
};
