import {
  IdentityErrorCode,
  type IdentityValidation,
} from '@murr/contracts/server/identity';
import { MachinesErrorCode } from '@murr/contracts/server/machines';

import { apiErrorOf, errorKind, type ErrorKind } from '../api';

/** Answers to the pairing request, which only the daemon sends. */
type DaemonErrorCode =
  | typeof MachinesErrorCode.PairingCodeInvalid
  | typeof MachinesErrorCode.MachineKeyInvalid;

export type ServerErrorCode =
  IdentityErrorCode | Exclude<MachinesErrorCode, DaemonErrorCode>;

const keyByCode = {
  [IdentityErrorCode.Unauthenticated]: 'identity.unauthenticated',
  [IdentityErrorCode.InvalidCredentials]: 'identity.invalidCredentials',
  [IdentityErrorCode.EmailAlreadyTaken]: 'identity.emailAlreadyTaken',
  [MachinesErrorCode.MachineNotFound]: 'machines.machineNotFound',
} as const satisfies Record<ServerErrorCode, string>;

export type ErrorKey =
  | IdentityValidation
  | (typeof keyByCode)[ServerErrorCode]
  | `common.${ErrorKind | 'invalidValue'}`;

export const isKnownCode = (code: string): code is ServerErrorCode =>
  Object.hasOwn(keyByCode, code);

export const errorKey = (error: unknown): ErrorKey => {
  const code = apiErrorOf(error)?.code;
  return code && isKnownCode(code)
    ? keyByCode[code]
    : `common.${errorKind(error)}`;
};
