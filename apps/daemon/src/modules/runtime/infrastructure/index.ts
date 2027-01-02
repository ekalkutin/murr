import type { Provider } from '@nestjs/common';

import {
  RUNTIME_DETECTORS,
  type RuntimeDetector,
} from '../application/ports/index.js';

import { ClaudeCodeDetector } from './adapters/claude-code-detector.impl.js';
import { CodexDetector } from './adapters/codex-detector.impl.js';
import { Executables } from './cli/executables.js';
import { readShellPath } from './cli/read-shell-path.js';

export const INFRASTRUCTURE_PROVIDERS: Provider[] = [
  { provide: Executables, useFactory: () => new Executables(readShellPath) },
  ClaudeCodeDetector,
  CodexDetector,
  {
    provide: RUNTIME_DETECTORS,
    useFactory: (...detectors: RuntimeDetector[]) => detectors,
    inject: [ClaudeCodeDetector, CodexDetector],
  },
];
