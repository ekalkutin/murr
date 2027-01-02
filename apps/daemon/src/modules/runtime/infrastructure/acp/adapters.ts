import type { AcpAdapter } from './acp-adapter.js';
// Файл пишет `pnpm --filter @murr/daemon adapters:update`.
import adapters from './adapters.json' with { type: 'json' };

export const CLAUDE_CODE_ADAPTER: AcpAdapter = adapters.claudeCode;
export const CODEX_ADAPTER: AcpAdapter = adapters.codex;
