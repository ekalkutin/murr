import { z } from 'zod';

export const SkillLimits = {
  nameMaxLength: 64,
  descriptionMaxLength: 1024,
  instructionsMaxBytes: 128 * 1024,
  filesMaxCount: 500,
  filesMaxBytes: 20 * 1024 * 1024,
  /** A larger file is installed too, but cannot be looked at. */
  shownFileMaxBytes: 256 * 1024,
  skillsPerLinkMaxCount: 200,
  skillsPerAgentMaxCount: 50,
  linkMaxLength: 2048,
  pathMaxLength: 1024,
} as const;

/** What the agent calls the skill, and the name of its folder. */
export const skillNameSchema = z
  .string()
  .max(SkillLimits.nameMaxLength)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

/** Also refuses what Windows cannot store and what would look like another name. */
const FORBIDDEN_IN_PATH = /[\p{C}\p{Zl}\p{Zp}\\:*?"<>|]/u;

const skillPathSchema = z
  .string()
  .max(SkillLimits.pathMaxLength)
  .refine(
    (path) =>
      !FORBIDDEN_IN_PATH.test(path) &&
      path.split('/').every((part) => part && !/^\.{1,2}$|[. ]$/.test(part)),
  );

/** A file of a skill, relative to its folder. */
export const skillFilePathSchema = skillPathSchema;

/** Always this content: a commit never changes. */
export const skillSourceSchema = z.object({
  /** On github.com. */
  owner: z.string().regex(/^[a-z\d](?:[a-z\d-]{0,38})$/i),
  repo: z
    .string()
    .regex(/^[\w.-]{1,100}$/)
    .refine((repo) => !/^\.{1,2}$/.test(repo)),
  commit: z.string().regex(/^[\da-f]{40}$/),
  /** The folder with `SKILL.md`, empty for the root of the repository. */
  path: z.union([z.literal(''), skillPathSchema]),
});
export type SkillSourceDto = z.infer<typeof skillSourceSchema>;

const skillSummarySchema = z.object({
  name: skillNameSchema,
  description: z.string().max(SkillLimits.descriptionMaxLength),
  source: skillSourceSchema,
});

/** One of the skills a link leads to. */
export const foundSkillSchema = skillSummarySchema;
export type FoundSkillDto = z.infer<typeof foundSkillSchema>;

const skillPermissionsSchema = z.object({
  /**
   * `allowed-tools`: what the skill wants to do without asking, for example
   * `Bash(git:*)`. Claude Code follows it, Codex does not.
   */
  allowedTools: z.array(z.string()),
  /** `hooks`: commands Claude Code runs by itself once the skill is in use. */
  hasHooks: z.boolean(),
});

export const skillFileSchema = z.object({
  path: skillFilePathSchema,
  sizeBytes: z.int().nonnegative(),
  /** Can be run, as far as its mode, name or first line tell. */
  isScript: z.boolean(),
});
export type SkillFileDto = z.infer<typeof skillFileSchema>;

export const skillPreviewSchema = skillSummarySchema.extend({
  ...skillPermissionsSchema.shape,
  /** The whole `SKILL.md` as it is. */
  instructions: z.string(),
  /**
   * All files that will be installed, `SKILL.md` first. Those whose name or
   * folder starts with a dot are left out: they are no part of a skill, and
   * Claude Code would take `.claude-plugin` for a plugin.
   */
  files: z.array(skillFileSchema),
});
export type SkillPreviewDto = z.infer<typeof skillPreviewSchema>;

export const installedSkillSchema = skillSummarySchema.extend({
  ...skillPermissionsSchema.shape,
  installedAt: z.iso.datetime(),
});
export type InstalledSkillDto = z.infer<typeof installedSkillSchema>;
