import { z } from 'zod';

import {
  IdentityApi,
  newDeviceSchema,
  type NewDeviceDto,
} from '@murr/contracts/server/identity';

import { baseApi, NEW_DEVICES_TAG } from '../../../shared/api';
import { resetCacheOnSuccess } from '../../../shared/session';
import { disownedDevice, endedSession } from '../model/sign-out-reasons';

type SessionId = NewDeviceDto['sessionId'];

const newDevicesApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getNewDevices: build.query<NewDeviceDto[], void>({
      query: () => IdentityApi.NewDevices,
      responseSchema: z.array(newDeviceSchema),
      providesTags: [NEW_DEVICES_TAG],
    }),
    confirmNewDevice: build.mutation<unknown, SessionId>({
      query: (id) => ({
        url: IdentityApi.ConfirmNewDevice.replace(':sessionId', id),
        method: 'POST',
      }),
      invalidatesTags: [NEW_DEVICES_TAG],
    }),
    disownNewDevice: build.mutation<unknown, SessionId>({
      query: (id) => ({
        url: IdentityApi.DisownNewDevice.replace(':sessionId', id),
        method: 'POST',
      }),
      // The reset leads to the sign-in page, which reads the reason.
      onQueryStarted: (id, mutation) => {
        void mutation.queryFulfilled.then(
          () => {
            endedSession.forget();
            disownedDevice.remember();
          },
          () => undefined,
        );
        return resetCacheOnSuccess(id, mutation);
      },
    }),
  }),
});

export const {
  useGetNewDevicesQuery,
  useConfirmNewDeviceMutation,
  useDisownNewDeviceMutation,
} = newDevicesApi;
