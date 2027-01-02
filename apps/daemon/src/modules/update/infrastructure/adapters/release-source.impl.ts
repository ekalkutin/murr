import { ReleaseUnavailable } from '../../application/exceptions/index.js';
import { ReleaseSource } from '../../application/ports/index.js';
import type { Release } from '../../domain/index.js';

const REQUEST_TIMEOUT_MS = 30_000;
const VERSION_LINE = /^DAEMON_VERSION='(\d+\.\d+\.\d+)'$/m;

/** У каждого релиза свой install.sh, и версия записана прямо в нём. */
export class ReleaseSourceImpl extends ReleaseSource {
  constructor(private readonly installerUrl: string) {
    super();
  }

  public override async latest(stop?: AbortSignal): Promise<Release> {
    const installer = await this.download(stop);
    const version = VERSION_LINE.exec(installer)?.[1];
    if (!version) throw new ReleaseUnavailable();

    return { version, installer };
  }

  private async download(stop?: AbortSignal): Promise<string> {
    const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(this.installerUrl, {
        signal: stop ? AbortSignal.any([stop, timeout]) : timeout,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      return await response.text();
    } catch (error) {
      throw new ReleaseUnavailable({ cause: error });
    }
  }
}
