import {
  AdapterNotInstalledException,
  RuntimeNotInstalledException,
} from '../../application/exceptions/index.js';
import {
  RuntimeLauncher,
  type OpenSessionOptions,
  type RuntimeSession,
} from '../../application/ports/index.js';
import type { Executables } from '../cli/executables.js';

import { AcpSession } from './acp-session.js';
import { AdapterProcess } from './adapter-process.js';
import { findAdapter } from './find-adapter.js';

/** Runtime, который работает через ACP-адаптер и CLI пользователя. */
export abstract class AcpLauncher extends RuntimeLauncher {
  protected abstract readonly command: string;
  protected abstract readonly adapterPackage: string;
  /** Переменная, в которой адаптер ждёт путь к CLI. */
  protected abstract readonly cliPathVariable: string;

  constructor(private readonly executables: Executables) {
    super();
  }

  public override async open(
    options: OpenSessionOptions,
  ): Promise<RuntimeSession> {
    const cli = await this.executables.find(this.command);
    if (!cli) throw new RuntimeNotInstalledException(this.kind);

    const adapterPath = findAdapter(this.adapterPackage);
    if (!adapterPath) throw new AdapterNotInstalledException(this.kind);

    const adapter = new AdapterProcess(adapterPath, {
      ...cli.environment(),
      [this.cliPathVariable]: cli.path,
    });
    return AcpSession.open(adapter, options);
  }
}
