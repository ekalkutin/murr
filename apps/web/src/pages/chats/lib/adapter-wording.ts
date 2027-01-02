/** What the ACP adapters of Claude Code and Codex say in fixed English words. */

const HEADINGS = {
  'Run command?': 'approvalCommand',
  'Allow network access?': 'approvalNetwork',
  'Make edits?': 'approvalEdits',
  'Grant permissions?': 'approvalPermissions',
  'Run MCP tool?': 'approvalMcpTool',
  'Respond to MCP server?': 'approvalMcpForm',
  'Open MCP server URL?': 'approvalMcpUrl',
  'Implement this plan?': 'approvalPlan',
  'Ready to code?': 'approvalPlan',
  'Use tool?': 'approvalTool',
} as const;

/** They follow a heading and only repeat it. */
const REPEATED: Record<string, readonly string[]> = {
  'Make edits?': ['Editing files', 'Edit files'],
  'Grant permissions?': ['Additional sandbox permissions'],
};

const OPTIONS = {
  'Yes, grant these permissions for this turn': 'approveForTurn',
  'Yes, grant for this turn with strict auto review': 'approveWithReview',
  'No, continue without running it': 'rejectAndContinue',
  'No, and tell Codex what to do differently': 'rejectAndStop',
} as const;

const REASON = 'Reason: ';

const messageOf = <Messages extends Record<string, string>>(
  messages: Messages,
  text: string,
): Messages[keyof Messages] | null =>
  Object.hasOwn(messages, text) ? messages[text as keyof Messages] : null;

/** `null` when the heading is the command or the action itself. */
export const headingMessage = (title: string) => messageOf(HEADINGS, title);

export const optionMessage = (name: string) => messageOf(OPTIONS, name);

export const splitDescription = (
  title: string,
  description: string | null,
): { reason: string | null; details: string } => {
  const details = (description ?? '')
    .split('\n\n')
    .filter((part) => !REPEATED[title]?.includes(part))
    .join('\n\n');
  if (!details.startsWith(REASON)) return { reason: null, details };

  const [reason = '', ...rest] = details.slice(REASON.length).split('\n\n');
  return { reason, details: rest.join('\n\n') };
};
