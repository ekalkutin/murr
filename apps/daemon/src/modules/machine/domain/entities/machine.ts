import { machineAuthenticationText } from '@murr/contracts/server/machines';

import type { MachineKey } from '../value-objects/index.js';

type Props = Readonly<{
  id: string;
  name: string;
  serverUrl: string;
  key: MachineKey;
}>;

/** Эта машина после привязки к серверу. */
export class Machine {
  public readonly id: string;
  public readonly name: string;
  public readonly serverUrl: string;
  public readonly key: MachineKey;

  constructor(props: Props) {
    this.id = props.id;
    this.name = props.name;
    this.serverUrl = props.serverUrl;
    this.key = props.key;
  }

  public answerChallenge(nonce: string): string {
    return this.key.sign(machineAuthenticationText(this.id, nonce));
  }
}
