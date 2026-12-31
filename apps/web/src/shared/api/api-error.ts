import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';

import {
  apiErrorSchema,
  type ApiErrorDto,
} from '@murr/contracts/server/errors';

export const ErrorKind = {
  Connection: 'connection',
  Unexpected: 'unexpected',
} as const;
export type ErrorKind = (typeof ErrorKind)[keyof typeof ErrorKind];

const HttpStatus = {
  Unauthorized: 401,
  BadGateway: 502,
  ServiceUnavailable: 503,
  GatewayTimeout: 504,
} as const;

/** RTK Query sets these instead of an HTTP status. */
const RequestFailure = {
  Network: 'FETCH_ERROR',
  Timeout: 'TIMEOUT_ERROR',
  InvalidJson: 'PARSING_ERROR',
} as const satisfies Record<string, FetchBaseQueryError['status']>;

const connectionStatuses: FetchBaseQueryError['status'][] = [
  RequestFailure.Network,
  RequestFailure.Timeout,
  HttpStatus.BadGateway,
  HttpStatus.ServiceUnavailable,
  HttpStatus.GatewayTimeout,
];

const isRequestError = (error: unknown): error is FetchBaseQueryError =>
  typeof error === 'object' && error !== null && 'status' in error;

// A proxy answers with HTML, so its status is next to the parsing error.
const statusOf = (error: FetchBaseQueryError) =>
  error.status === RequestFailure.InvalidJson
    ? error.originalStatus
    : error.status;

export const errorKind = (error: unknown): ErrorKind =>
  isRequestError(error) && connectionStatuses.includes(statusOf(error))
    ? ErrorKind.Connection
    : ErrorKind.Unexpected;

export const isUnauthorized = (error: unknown): boolean =>
  isRequestError(error) && error.status === HttpStatus.Unauthorized;

export const apiErrorOf = (error: unknown): ApiErrorDto | undefined =>
  isRequestError(error) ? apiErrorSchema.safeParse(error.data).data : undefined;
