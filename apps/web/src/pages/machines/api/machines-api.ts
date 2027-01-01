import { z } from 'zod';

import {
  createdPairingCodeSchema,
  MachinesApi,
  machineSchema,
  type CreatedPairingCodeDto,
  type MachineDto,
} from '@murr/contracts/server/machines';

import { baseApi } from '../../../shared/api';

const MACHINES_TAG = 'Machines';

const machinesApi = baseApi
  .enhanceEndpoints({ addTagTypes: [MACHINES_TAG] })
  .injectEndpoints({
    endpoints: (build) => ({
      getMachines: build.query<MachineDto[], void>({
        query: () => MachinesApi.List,
        responseSchema: z.array(machineSchema),
        providesTags: [MACHINES_TAG],
      }),
      createPairingCode: build.mutation<CreatedPairingCodeDto, void>({
        query: () => ({
          url: MachinesApi.CreatePairingCode,
          method: 'POST',
        }),
        responseSchema: createdPairingCodeSchema,
      }),
      unpairMachine: build.mutation<unknown, string>({
        query: (machineId) => ({
          url: MachinesApi.Unpair.replace(':machineId', machineId),
          method: 'DELETE',
        }),
        invalidatesTags: [MACHINES_TAG],
      }),
    }),
  });

export const {
  useCreatePairingCodeMutation,
  useGetMachinesQuery,
  useUnpairMachineMutation,
} = machinesApi;
