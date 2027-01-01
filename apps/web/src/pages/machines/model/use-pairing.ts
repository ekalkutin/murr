import { useEffect, useState } from 'react';

import type { MachineDto } from '@murr/contracts/server/machines';

import { useCreatePairingCodeMutation } from '../api/machines-api';

/** Gives out a code and finds the machine that appears while it is open. */
export const usePairing = (workspaceId: string, machines: MachineDto[]) => {
  const [isOpen, setIsOpen] = useState(false);
  const [knownIds, setKnownIds] = useState<string[]>([]);
  const [expiredCode, setExpiredCode] = useState<string>();
  const [createCode, { data, isError }] = useCreatePairingCodeMutation();

  useEffect(() => {
    if (!data) return;

    const expiration = setTimeout(
      () => setExpiredCode(data.code),
      data.expiresInMs,
    );
    return () => clearTimeout(expiration);
  }, [data]);

  const requestCode = () => void createCode({ workspaceId });
  const open = () => {
    setKnownIds(machines.map(({ id }) => id));
    setIsOpen(true);
    requestCode();
  };

  return {
    isOpen,
    setIsOpen,
    open,
    requestCode,
    code: data?.code,
    isExpired: data !== undefined && data.code === expiredCode,
    isError,
    pairedMachine: machines.find(({ id }) => !knownIds.includes(id)),
  };
};

export type Pairing = ReturnType<typeof usePairing>;
