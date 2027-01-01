import {
  IdentityErrorCode,
  type IdentityValidation,
} from '@murr/contracts/server/identity';
import { MachinesErrorCode } from '@murr/contracts/server/machines';

import { apiErrorOf, errorKind, type ErrorKind } from '../api';

export type ServerErrorCode = IdentityErrorCode | MachinesErrorCode;

const keyByCode = {
  [IdentityErrorCode.Unauthenticated]: 'identity.unauthenticated',
  [IdentityErrorCode.InvalidCredentials]: 'identity.invalidCredentials',
  [IdentityErrorCode.EmailAlreadyTaken]: 'identity.emailAlreadyTaken',
  [MachinesErrorCode.PairingCodeInvalid]: 'machines.pairingCodeInvalid',
  [MachinesErrorCode.MachineKeyInvalid]: 'machines.machineKeyInvalid',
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
