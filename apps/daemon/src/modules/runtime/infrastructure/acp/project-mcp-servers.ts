import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/**
 * Имена серверов из `.mcp.json` в этих папках и выше. Claude Code через SDK
 * запускает их без вопроса, а файл мог прийти вместе с чужим репозиторием.
 */
export const findProjectMcpServers = (folders: readonly string[]): string[] => {
  const paths = new Set(folders.flatMap(withParents));
  return [...new Set([...paths].flatMap(readNames))];
};

const withParents = (folder: string): string[] => {
  const parent = dirname(folder);
  return parent === folder ? [folder] : [folder, ...withParents(parent)];
};

const readNames = (folder: string): string[] => {
  try {
    const content: unknown = JSON.parse(
      readFileSync(join(folder, '.mcp.json'), 'utf8'),
    );
    const servers =
      content && typeof content === 'object' && 'mcpServers' in content
        ? content.mcpServers
        : null;
    return servers && typeof servers === 'object' ? Object.keys(servers) : [];
  } catch {
    // Файл, который не прочитать, не прочитает и Claude.
    return [];
  }
};
