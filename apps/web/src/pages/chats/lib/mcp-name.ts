import { McpLimits } from '@murr/contracts/daemon/chats';

const COMMON_LABELS = new Set(['mcp', 'www', 'api', 'server']);
const LAUNCHERS = new Set([
  'npx',
  'bunx',
  'uvx',
  'pnpm',
  'dlx',
  'docker',
  'run',
]);
const COMMON_ENDS = /^(?:mcp-)?(?:server-)?|(?:-mcp)?(?:-server)?(?:-mcp)?$/g;

const toName = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, McpLimits.nameMaxLength)
    .replace(/^-+|-+$/g, '');

/** `https://mcp.notion.com/mcp` is `notion`. */
export const nameOfAddress = (address: string): string => {
  if (!URL.canParse(address)) return '';
  const { hostname } = new URL(address);
  if (/^[\d.]+$|^\[/.test(hostname)) return '';
  const labels = hostname.split('.');
  const site = labels.length > 1 ? labels.slice(0, -1) : labels;
  return toName(site.findLast((label) => !COMMON_LABELS.has(label)) ?? '');
};

/** `npx -y @modelcontextprotocol/server-filesystem ~` is `filesystem`. */
export const nameOfCommand = (words: string[]): string => {
  const program = words.find(
    (word) => word && !word.startsWith('-') && !LAUNCHERS.has(word),
  );
  const file = (program ?? '')
    .split(/[\\/]/)
    .at(-1)!
    .replace(/(?<=.)@.*$|\.\w+$/, '');
  return toName(file.replace(COMMON_ENDS, '') || file);
};
