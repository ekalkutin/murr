import {
  MachinesApi,
  RuntimeUpdateStatus,
} from '@murr/contracts/server/machines';

import { baseApi, MACHINES_TAG, machinesApi } from '../../../shared/api';

const runtimeApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    updateRuntime: build.mutation<unknown, string>({
      query: (runtimeId) => ({
        url: MachinesApi.UpdateRuntime.replace(':runtimeId', runtimeId),
        method: 'POST',
      }),
      // Otherwise the button would come back until the list is refreshed.
      onQueryStarted: async (runtimeId, { dispatch, queryFulfilled }) => {
        const patch = dispatch(
          machinesApi.util.updateQueryData(
            'getMachines',
            undefined,
            (machines) => {
              const runtime = machines
                .flatMap(({ runtimes }) => runtimes)
                .find(({ id }) => id === runtimeId);
              if (runtime) runtime.updateStatus = RuntimeUpdateStatus.Updating;
            },
          ),
        );
        await queryFulfilled.catch(patch.undo);
      },
      invalidatesTags: [MACHINES_TAG],
    }),
    cancelRuntimeUpdate: build.mutation<unknown, string>({
      query: (runtimeId) => ({
        url: MachinesApi.CancelRuntimeUpdate.replace(':runtimeId', runtimeId),
        method: 'DELETE',
      }),
      invalidatesTags: [MACHINES_TAG],
    }),
  }),
});

export const { useCancelRuntimeUpdateMutation, useUpdateRuntimeMutation } =
  runtimeApi;
