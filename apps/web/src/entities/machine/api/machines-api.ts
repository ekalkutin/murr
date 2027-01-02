import { z } from 'zod';

import {
  MachinesApi,
  machineSchema,
  type MachineDto,
} from '@murr/contracts/server/machines';

import { baseApi } from '../../../shared/api';

export const MACHINES_TAG = 'Machines';

export const machinesApi = baseApi
  .enhanceEndpoints({ addTagTypes: [MACHINES_TAG] })
  .injectEndpoints({
    endpoints: (build) => ({
      getMachines: build.query<MachineDto[], void>({
        query: () => MachinesApi.List,
        responseSchema: z.array(machineSchema),
        providesTags: [MACHINES_TAG],
      }),
    }),
  });

export const { useGetMachinesQuery } = machinesApi;
