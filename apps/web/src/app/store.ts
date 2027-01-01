import { configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';

import { baseApi } from '../shared/api';
import { sessionExpiryMiddleware } from '../shared/session';

export const store = configureStore({
  reducer: { [baseApi.reducerPath]: baseApi.reducer },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware()
      .prepend(sessionExpiryMiddleware)
      .concat(baseApi.middleware),
});

setupListeners(store.dispatch);
