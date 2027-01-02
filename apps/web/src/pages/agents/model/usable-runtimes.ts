import {
  MachineStatus,
  RuntimeStatus,
  type MachineDto,
} from '@murr/contracts/server/machines';

/** Machines with the runtimes that are installed on them or already chosen. */
export const withUsableRuntimes = (
  machines: MachineDto[],
  chosenId: string | null = null,
): MachineDto[] =>
  machines
    .map((machine) => ({
      ...machine,
      runtimes: machine.runtimes.filter(
        ({ id, status }) =>
          status !== RuntimeStatus.NotInstalled || id === chosenId,
      ),
    }))
    .filter(({ runtimes }) => runtimes.length > 0);

/** Prefers a runtime that can start working right away. */
export const defaultRuntimeId = (machines: MachineDto[]): string => {
  const ready = machines.flatMap(({ status, runtimes }) =>
    runtimes
      .filter((runtime) => runtime.status === RuntimeStatus.Ready)
      .map(({ id }) => ({ id, isOnline: status === MachineStatus.Online })),
  );

  return (ready.find(({ isOnline }) => isOnline) ?? ready[0])?.id ?? '';
};

export const findRuntime = (machines: MachineDto[], id: string | null) => {
  for (const machine of machines) {
    const runtime = machine.runtimes.find((known) => known.id === id);
    if (runtime) return { machine, runtime };
  }
};
