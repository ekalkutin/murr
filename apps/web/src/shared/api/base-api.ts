import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';

import { API_PREFIX } from '@murr/contracts/server/address';

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: fetchBaseQuery({ baseUrl: API_PREFIX, timeout: 15_000 }),
  endpoints: () => ({}),
});
