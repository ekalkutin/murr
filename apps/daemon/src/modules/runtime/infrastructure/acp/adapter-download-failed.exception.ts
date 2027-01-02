import { DaemonException } from '../../../../shared/daemon.exception.js';

export class AdapterDownloadFailedException extends DaemonException {
  constructor(adapterName: string, options?: ErrorOptions) {
    const reason =
      options?.cause instanceof Error ? `: ${options.cause.message}` : '.';

    super(`Could not download ${adapterName}${reason}`, options);
  }
}
