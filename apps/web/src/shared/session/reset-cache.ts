import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';

import { baseApi } from '../api';

type Mutation = {
  dispatch: ThunkDispatch<unknown, unknown, UnknownAction>;
  queryFulfilled: Promise<unknown>;
};

/** Drops the data of the previous session. Mounted queries load again. */
export const resetCacheOnSuccess = (
  _: unknown,
  { dispatch, queryFulfilled }: Mutation,
) =>
  queryFulfilled.then(
    () => void dispatch(baseApi.util.resetApiState()),
    () => undefined,
  );
