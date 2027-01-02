import { join } from 'node:path';

import type { Provider } from '@nestjs/common';

import { murrData } from '../../../shared/murr-data.js';
import {
  RUNTIME_DETECTORS,
  RUNTIME_LAUNCHERS,
  type RuntimeDetector,
  type RuntimeLauncher,
} from '../application/ports/index.js';

import { AdapterStore } from './acp/adapter-store.js';
import { ClaudeCodeDetector } from './adapters/claude-code-detector.impl.js';
import { ClaudeCodeLauncher } from './adapters/claude-code-launcher.impl.js';
import { CodexDetector } from './adapters/codex-detector.impl.js';
import { CodexLauncher } from './adapters/codex-launcher.impl.js';
import { Executables } from './cli/executables.js';
import { readShellPath } from './cli/read-shell-path.js';

const NPM_REGISTRY_URL = 'https://registry.npmjs.org';

export const INFRASTRUCTURE_PROVIDERS: Provider[] = [
  { provide: Executables, useFactory: () => new Executables(readShellPath) },
  ClaudeCodeDetector,
  CodexDetector,
  {
    provide: RUNTIME_DETECTORS,
    useFactory: (...detectors: RuntimeDetector[]) => detectors,
    inject: [ClaudeCodeDetector, CodexDetector],
  },
  {
    provide: AdapterStore,
    useFactory: () =>
      new AdapterStore(join(murrData(), 'adapters'), NPM_REGISTRY_URL),
  },
  ClaudeCodeLauncher,
  CodexLauncher,
  {
    provide: RUNTIME_LAUNCHERS,
    useFactory: (...launchers: RuntimeLauncher[]) => launchers,
    inject: [ClaudeCodeLauncher, CodexLauncher],
  },
];
