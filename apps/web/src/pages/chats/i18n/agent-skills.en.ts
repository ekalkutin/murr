export default {
  list: 'Skills added here',
  loading: 'Loading skills',
  add: 'Add',
  ownSkillsNote:
    'Your own skills and those of projects work too, but are not shown here.',
  emptyTitle: 'No skills yet',
  emptyText: 'A skill teaches the agent a task: add one by a GitHub link.',
  backToSkills: 'Back to all skills',
  cancel: 'Cancel',
  back: 'Back',

  newSkill: 'New skill',
  link: 'GitHub link',
  linkHint: 'To a repository, a folder or SKILL.md. Not a private one.',
  find: 'Find',
  finding: 'Looking. This can take up to five minutes.',
  found: 'Skills found: {{count}}',
  filter: 'Filter by name',
  nothingMatches: 'Nothing matches',
  isAdded: 'added',

  previewLoading: 'Loading the skill',
  files: 'Files: {{count}}',
  script: 'script',
  showFiles: 'Show files',
  fileLoading: 'Loading the file',
  notShown: 'Not text, or larger than {{size}}.',
  install: 'Install',
  installing: 'Installing…',
  alreadyAdded: 'The agent already has this skill.',
  nameTaken: 'The agent has another “{{name}}”. Remove it first.',
  installed: 'Works from the next message',

  allowedTools: 'Claude Code may do this without asking:',
  hooks:
    'Claude Code will run the commands from “hooks” in SKILL.md by itself.',

  remove: 'Remove',
  removeTitle: 'Remove {{name}}?',
  removeText: 'The agent will stop using it from the next message.',

  outdatedText: 'It can’t show skills yet. Run “murr update” there.',
  unavailableTitle: 'The skills didn’t open',
  notInstalled: 'Not installed. {{reason}}',
  notRemoved: 'Not removed. {{reason}}',
  reasonLinkInvalid:
    'This link won’t do. Use one to a repository, a folder or SKILL.md on a branch or tag, not on a commit.',
  reasonSourceNotFound: 'Nothing is there, or the repository is private.',
  reasonSourceUnavailable: 'GitHub didn’t answer. Try again.',
  reasonSourceTooLarge: 'The repository is too large.',
  reasonNotFound: 'There is no SKILL.md with a name and a description.',
  reasonTooLarge: 'The skill is too large.',
  reasonUnsafe: 'The skill has unsafe links or file names.',
  reasonNameTaken:
    'The agent has another skill with this name. Remove it first.',
  reasonFull: 'The agent already has {{count}} skills. Remove one.',
  reasonUnreadable:
    'There is a link or a file in place of the folder for skills on the machine.',
  reasonAgentNotFound: 'The machine doesn’t know this agent yet. Try again.',
  reasonStorage: 'The machine couldn’t write it, its disk may be full.',
  reasonOutdated: 'Murr on the machine is too old. Run “murr update” there.',
  reasonOther: 'The machine refused. Try again.',
};
