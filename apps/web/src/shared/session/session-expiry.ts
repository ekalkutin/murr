import {
  createListenerMiddleware,
  isRejectedWithValue,
} from '@reduxjs/toolkit';

import { IdentityErrorCode } from '@murr/contracts/server/identity';

import { apiErrorOf } from '../api';

import { accountApi } from './account-api';

const { getAccount } = accountApi.endpoints;

const sessionExpiry = createListenerMiddleware();

// The account query is what the layouts watch to leave for the sign-in page.
sessionExpiry.startListening({
  matcher: isRejectedWithValue,
  effect: (action, { dispatch }) => {
    const isExpired =
      apiErrorOf(action.payload)?.code === IdentityErrorCode.Unauthenticated;
    if (!isExpired || getAccount.matchRejected(action)) return;

    void dispatch(
      getAccount.initiate(undefined, { forceRefetch: true, subscribe: false }),
    );
  },
});

/** Checks the account again when any request finds the session expired. */
export const sessionExpiryMiddleware = sessionExpiry.middleware;
