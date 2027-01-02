import { RuntimeStatus } from '@murr/contracts/server/machines';

import { RuntimeNotReadyException } from '../../application/exceptions/index.js';
import {
  RuntimeLauncher,
  type OpenRuntimeSessionOptions,
  type RuntimeSession,
} from '../../application/ports/index.js';
import type { Executables } from '../cli/executables.js';

import type { AcpAdapter } from './acp-adapter.js';
import { AcpSession, type AcpProfile } from './acp-session.js';
import { AdapterProcess } from './adapter-process.js';
import type { AdapterStore } from './adapter-store.js';

/** Runtime, который работает через ACP-адаптер и CLI пользователя. */
export abstract class AcpLauncher extends RuntimeLauncher {
  protected abstract readonly command: string;
  protected abstract readonly adapter: AcpAdapter;
  /** Переменная, в которой адаптер ждёт путь к CLI. */
  protected abstract readonly cliPathVariable: string;
  protected abstract readonly profile: AcpProfile;

  constructor(
    private readonly executables: Executables,
    private readonly adapters: AdapterStore,
  ) {
    super();
  }

  public override async open(
    options: OpenRuntimeSessionOptions,
  ): Promise<RuntimeSession> {
    const cli = await this.executables.find(this.command);
    if (!cli)
      throw new RuntimeNotReadyException(this.kind, RuntimeStatus.NotInstalled);

    const adapterPath = await this.adapters.provide(this.adapter);
    options.signal?.throwIfAborted();
    const adapterProcess = new AdapterProcess(adapterPath, {
      ...cli.environment(),
      ...this.environmentFor(options),
      ...withoutProxy(cli.environment()),
      [this.cliPathVariable]: cli.path,
    });
    options.signal?.addEventListener('abort', () => adapterProcess.kill(), {
      once: true,
    });
    return AcpSession.open(adapterProcess, this.profile, options);
  }

  protected abstract environmentFor(
    options: OpenRuntimeSessionOptions,
  ): NodeJS.ProcessEnv;
}

/** Серверы от Murr слушают на этой машине, и чужому прокси их ключи не нужны. */
const withoutProxy = ({
  NO_PROXY,
  no_proxy = NO_PROXY,
}: NodeJS.ProcessEnv): NodeJS.ProcessEnv => {
  const value = [no_proxy, '127.0.0.1'].filter(Boolean).join(',');
  return { NO_PROXY: value, no_proxy: value };
};
