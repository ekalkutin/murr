import {
  AgentsApi,
  agentSchema,
  AgentsErrorCode,
  type AgentDto,
  type CreateAgentDto,
  type UpdateAgentDto,
} from '@murr/contracts/server/agents';

import {
  AGENTS_TAG,
  apiErrorOf,
  baseApi,
  MACHINES_TAG,
} from '../../../shared/api';

/** A missing runtime means that the known machines are out of date. */
const tagsAfterSave = (_agent: unknown, error: unknown) =>
  apiErrorOf(error)?.code === AgentsErrorCode.RuntimeNotFound
    ? ([AGENTS_TAG, MACHINES_TAG] as const)
    : ([AGENTS_TAG] as const);

const agentsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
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
  useUpdateAgentMutation,
} = agentsApi;
