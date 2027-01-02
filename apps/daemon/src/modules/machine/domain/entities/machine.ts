import {
  machineAuthenticationText,
  machineRestorationText,
} from '@murr/contracts/server/machines';

import type { MachineKey } from '../value-objects/index.js';

type Props = Readonly<{
  id: string;
  name: string;
  serverUrl: string;
  key: MachineKey;
  /** Неизвестен у привязок, которые сделал прежний Murr. */
  accountId: string | null;
}>;

/** Эта машина после привязки к серверу. */
export class Machine {
  public readonly id: string;
  public readonly name: string;
  public readonly serverUrl: string;
  public readonly key: MachineKey;
  public readonly accountId: string | null;

  constructor(props: Props) {
    this.id = props.id;
    this.name = props.name;
    this.serverUrl = props.serverUrl;
    this.key = props.key;
    this.accountId = props.accountId;
  }

  /** Подтверждает, что вернуть просит сама машина. */
  public signRestoration(code: string): string {
    return this.key.sign(machineRestorationText(this.id, code, this.accountId));
  }

  public answerChallenge(nonce: string): string {
    return this.key.sign(machineAuthenticationText(this.id, nonce));
  }
}
