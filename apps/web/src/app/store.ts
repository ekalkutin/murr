import { configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';

import { agentsSlice } from '../entities/agent';
import { agentDockSlice } from '../features/agent-dock';
import { baseApi } from '../shared/api';

export const store = configureStore({
  reducer: {
    [baseApi.reducerPath]: baseApi.reducer,
    [agentsSlice.reducerPath]: agentsSlice.reducer,
    [agentDockSlice.reducerPath]: agentDockSlice.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(baseApi.middleware),
});

setupListeners(store.dispatch);
