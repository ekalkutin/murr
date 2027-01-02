import { z } from 'zod';

import {
  AgentsApi,
  agentSchema,
  AgentsErrorCode,
  type AgentDto,
  type CreateAgentDto,
  type UpdateAgentDto,
} from '@murr/contracts/server/agents';

import { apiErrorOf, baseApi, MACHINES_TAG } from '../../../shared/api';

const AGENTS_TAG = 'Agents';

/** A missing runtime means that the known machines are out of date. */
const tagsAfterSave = (_agent: unknown, error: unknown) =>
  apiErrorOf(error)?.code === AgentsErrorCode.RuntimeNotFound
    ? ([AGENTS_TAG, MACHINES_TAG] as const)
    : ([AGENTS_TAG] as const);

const agentsApi = baseApi
  .enhanceEndpoints({ addTagTypes: [AGENTS_TAG] })
  .injectEndpoints({
    endpoints: (build) => ({
      getAgents: build.query<AgentDto[], void>({
        query: () => AgentsApi.List,
        responseSchema: z.array(agentSchema),
        providesTags: [AGENTS_TAG],
      }),
      createAgent: build.mutation<AgentDto, CreateAgentDto>({
        query: (body) => ({ url: AgentsApi.Create, method: 'POST', body }),
        responseSchema: agentSchema,
        invalidatesTags: tagsAfterSave,
      }),
      updateAgent: build.mutation<AgentDto, { id: string } & UpdateAgentDto>({
        query: ({ id, ...body }) => ({
          url: AgentsApi.Update.replace(':agentId', id),
          method: 'PUT',
          body,
        }),
        responseSchema: agentSchema,
        invalidatesTags: tagsAfterSave,
      }),
      deleteAgent: build.mutation<unknown, string>({
        query: (agentId) => ({
          url: AgentsApi.Delete.replace(':agentId', agentId),
          method: 'DELETE',
        }),
        invalidatesTags: [AGENTS_TAG],
      }),
    }),
  });

export const {
  useCreateAgentMutation,
  useDeleteAgentMutation,
  useGetAgentsQuery,
  useUpdateAgentMutation,
} = agentsApi;
