import { parse } from 'yaml';
import { z } from 'zod';

import {
  SkillLimits,
  skillNameSchema,
  type SkillPreviewDto,
} from '@murr/contracts/daemon/chats';

export type SkillManifest = Pick<
  SkillPreviewDto,
  'name' | 'description' | 'allowedTools' | 'hasHooks'
>;

const FRONTMATTER = /^\uFEFF?---[ \t]*\r?\n([^]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
/** `Bash(git add:*)` содержит и пробел, и запятую, но это один инструмент. */
const TOOL = /(?:[^\s,(]|\([^)]*\)?)+/g;

const metadataSchema = z.object({
  name: z.unknown().optional(),
  description: z
    .string()
    .trim()
    .min(1)
    .transform((text) => text.slice(0, SkillLimits.descriptionMaxLength)),
  'allowed-tools': z
    .union([
      z.string().transform((text) => text.match(TOOL) ?? []),
      z.array(z.coerce.string()),
    ])
    .nullish(),
  hooks: z.unknown().optional(),
});

/** `null`, если это не skill. Без имени в самом файле его даёт папка. */
export const readSkillManifest = (
  instructions: string,
  folderName: string,
): SkillManifest | null => {
  const metadata = metadataSchema.safeParse(
    parseYaml(FRONTMATTER.exec(instructions)?.[1] ?? ''),
  );
  if (!metadata.success) return null;

  const { description, 'allowed-tools': allowedTools, hooks } = metadata.data;
  const name = [metadata.data.name, folderName.toLowerCase()]
    .map((name) => skillNameSchema.safeParse(name).data)
    .find(Boolean);
  if (!name) return null;

  return {
    name,
    description,
    allowedTools: allowedTools ?? [],
    hasHooks: (hooks ?? null) !== null,
  };
};

const parseYaml = (text: string): unknown => {
  try {
    // Без `merge` поле `hooks` можно было бы спрятать в `<<`.
    return parse(text, { merge: true, logLevel: 'error' });
  } catch {
    return null;
  }
};
