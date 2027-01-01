import { AgentMood, AgentStatus } from '../../../entities/agent';

export const agentMoods = {
  [AgentStatus.Idle]: AgentMood.Idle,
  [AgentStatus.Working]: AgentMood.Working,
  [AgentStatus.Waiting]: AgentMood.Waiting,
};
