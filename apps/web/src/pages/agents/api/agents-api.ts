import { z } from 'zod';

import {
  AgentsApi,
  agentSchema,
  type AgentDto,
  type CreateAgentDto,
  type UpdateAgentDto,
} from '@murr/contracts/server/agents';

import { baseApi } from '../../../shared/api';

const AGENTS_TAG = 'Agents';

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
        invalidatesTags: [AGENTS_TAG],
      }),
      updateAgent: build.mutation<AgentDto, { id: string } & UpdateAgentDto>({
        query: ({ id, ...body }) => ({
          url: AgentsApi.Update.replace(':agentId', id),
          method: 'PUT',
          body,
        }),
        responseSchema: agentSchema,
        invalidatesTags: [AGENTS_TAG],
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
