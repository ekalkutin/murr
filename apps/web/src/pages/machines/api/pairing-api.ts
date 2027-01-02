import {
  createdPairingCodeSchema,
  MachinesApi,
  type CreatedPairingCodeDto,
} from '@murr/contracts/server/machines';

import { baseApi, MACHINES_TAG } from '../../../shared/api';

const pairingApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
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

export const { useCreatePairingCodeMutation, useUnpairMachineMutation } =
  pairingApi;
