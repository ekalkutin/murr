import { Injectable } from '@nestjs/common';

import { ServiceNotSupported } from '../../application/exceptions/index.js';
import { SystemService } from '../../application/ports/index.js';

@Injectable()
export class UnsupportedService extends SystemService {
  public override async install(): Promise<void> {
    throw new ServiceNotSupported();
  }

  public override async uninstall(): Promise<void> {
    throw new ServiceNotSupported();
  }
}
