import {
  NotebookPenIcon,
  PlugIcon,
  PuzzleIcon,
  type LucideIcon,
} from 'lucide-react';

import { AgentSection } from '../model/agent-section';

export const SECTION_ICONS: Record<AgentSection, LucideIcon> = {
  [AgentSection.Memory]: NotebookPenIcon,
  [AgentSection.Skills]: PuzzleIcon,
  [AgentSection.Mcp]: PlugIcon,
};
