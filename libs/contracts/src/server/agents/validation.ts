export const AgentsLimits = {
  nameMaxLength: 40,
  descriptionMaxLength: 300,
  instructionsMaxLength: 20_000,
  avatarImageMaxBytes: 300 * 1024,
} as const;

export const AgentsValidation = {
  NameRequired: 'agents.nameRequired',
  NameTooLong: 'agents.nameTooLong',
  NameInvalid: 'agents.nameInvalid',
  DescriptionRequired: 'agents.descriptionRequired',
  DescriptionTooLong: 'agents.descriptionTooLong',
  InstructionsTooLong: 'agents.instructionsTooLong',
  RuntimeRequired: 'agents.runtimeRequired',
} as const;
export type AgentsValidation =
  (typeof AgentsValidation)[keyof typeof AgentsValidation];
