import { MachinesApi } from '@murr/contracts/server/machines';

import { baseApi, MACHINES_TAG } from '../../../shared/api';

const runtimeApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    updateRuntime: build.mutation<unknown, string>({
      query: (runtimeId) => ({
        url: MachinesApi.UpdateRuntime.replace(':runtimeId', runtimeId),
        method: 'POST',
      }),
      invalidatesTags: [MACHINES_TAG],
    }),
  }),
});

export const { useUpdateRuntimeMutation } = runtimeApi;
