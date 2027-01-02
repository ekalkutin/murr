import type { Provider } from '@nestjs/common';

import {
  RUNTIME_DETECTORS,
  RUNTIME_LAUNCHERS,
  type RuntimeDetector,
  type RuntimeLauncher,
} from '../application/ports/index.js';

import { ClaudeCodeDetector } from './adapters/claude-code-detector.impl.js';
import { ClaudeCodeLauncher } from './adapters/claude-code-launcher.impl.js';
import { CodexDetector } from './adapters/codex-detector.impl.js';
import { CodexLauncher } from './adapters/codex-launcher.impl.js';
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
  ClaudeCodeLauncher,
  CodexLauncher,
  {
    provide: RUNTIME_LAUNCHERS,
    useFactory: (...launchers: RuntimeLauncher[]) => launchers,
    inject: [ClaudeCodeLauncher, CodexLauncher],
  },
];
