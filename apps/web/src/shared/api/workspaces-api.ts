import { z } from 'zod';

import {
  WorkspacesApi,
  workspaceSchema,
  type WorkspaceDto,
} from '@murr/contracts/server/workspaces';

import { baseApi } from './base-api';

const workspacesApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getWorkspaces: build.query<WorkspaceDto[], void>({
      query: () => WorkspacesApi.List,
      responseSchema: z.array(workspaceSchema),
    }),
  }),
});

export const { useGetWorkspacesQuery } = workspacesApi;
