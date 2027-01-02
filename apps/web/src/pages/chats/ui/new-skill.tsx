import type React from 'react';

import type { InstalledSkillDto } from '@murr/contracts/daemon/chats';

import {
  NewSkillStep,
  type NewSkill as NewSkillModel,
} from '../model/use-new-skill';

import { NewSkillChoice } from './new-skill-choice';
import { NewSkillLink } from './new-skill-link';
import { NewSkillPreview } from './new-skill-preview';

export type NewSkillProps = {
  machineId: string;
  newSkill: NewSkillModel;
  installed: InstalledSkillDto[];
  isOnline: boolean;
  linkNotice?: React.ReactNode;
};

const STEPS: Record<NewSkillStep, React.FC<NewSkillProps>> = {
  [NewSkillStep.Link]: NewSkillLink,
  [NewSkillStep.Choice]: NewSkillChoice,
  [NewSkillStep.Preview]: NewSkillPreview,
};

export const NewSkill: React.FC<NewSkillProps> = (props) => {
  const Step = STEPS[props.newSkill.step];

  return <Step {...props} />;
};
