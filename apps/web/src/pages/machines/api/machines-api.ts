import { z } from 'zod';

import {
  createdPairingCodeSchema,
  MachinesApi,
  machineSchema,
  type CreatedPairingCodeDto,
  type CreatePairingCodeDto,
  type ListMachinesDto,
  type MachineDto,
} from '@murr/contracts/server/machines';

import { baseApi } from '../../../shared/api';

const MACHINES_TAG = 'Machines';

const machinesApi = baseApi
  .enhanceEndpoints({ addTagTypes: [MACHINES_TAG] })
  .injectEndpoints({
    endpoints: (build) => ({
      getMachines: build.query<MachineDto[], ListMachinesDto>({
        query: (params) => ({ url: MachinesApi.List, params }),
        responseSchema: z.array(machineSchema),
        providesTags: [MACHINES_TAG],
      }),
      createPairingCode: build.mutation<
        CreatedPairingCodeDto,
        CreatePairingCodeDto
      >({
        query: (body) => ({
          url: MachinesApi.CreatePairingCode,
          method: 'POST',
          body,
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
