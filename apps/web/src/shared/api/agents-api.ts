import { z } from 'zod';

import {
  AgentsApi,
  agentSchema,
  type AgentDto,
} from '@murr/contracts/server/agents';

import { AGENTS_TAG, baseApi } from './base-api';

export const agentsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getAgents: build.query<AgentDto[], void>({
      query: () => AgentsApi.List,
      responseSchema: z.array(agentSchema),
      providesTags: [AGENTS_TAG],
    }),
  }),
});

export const { useGetAgentsQuery } = agentsApi;
