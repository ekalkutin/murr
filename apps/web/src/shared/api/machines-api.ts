import { z } from 'zod';

import {
  MachinesApi,
  machineSchema,
  type MachineDto,
} from '@murr/contracts/server/machines';

import { baseApi, MACHINES_TAG } from './base-api';

export const machinesApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getMachines: build.query<MachineDto[], void>({
      query: () => MachinesApi.List,
      responseSchema: z.array(machineSchema),
      providesTags: [MACHINES_TAG],
    }),
  }),
});

export const { useGetMachinesQuery } = machinesApi;
