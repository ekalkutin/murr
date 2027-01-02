import { RuntimeKind } from '@murr/contracts/server/machines';

export const RUNTIME_NAMES: Record<RuntimeKind, string> = {
  [RuntimeKind.ClaudeCode]: 'Claude Code',
  [RuntimeKind.Codex]: 'Codex',
};
