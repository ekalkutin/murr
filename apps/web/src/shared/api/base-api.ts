import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';

import { API_PREFIX } from '@murr/contracts/server/address';

export const AGENTS_TAG = 'Agents';
export const MACHINES_TAG = 'Machines';
export const NEW_DEVICES_TAG = 'NewDevices';

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: fetchBaseQuery({ baseUrl: API_PREFIX, timeout: 15_000 }),
  tagTypes: [AGENTS_TAG, MACHINES_TAG, NEW_DEVICES_TAG],
  endpoints: () => ({}),
});
