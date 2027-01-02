export default {
  newTitle: 'New agent',
  editTitle: 'Edit agent',
  cancel: 'Cancel',
  color: 'Avatar color',
  face: 'Avatar face',
  faceOption: 'Face {{number}}',
  colors: {
    rouge: 'Red',
    orange: 'Orange',
    ambre: 'Amber',
    vert: 'Green',
    turquoise: 'Turquoise',
    bleu: 'Blue',
    violet: 'Violet',
    rose: 'Pink',
    brun: 'Brown',
    gris: 'Gray',
  },
  uploadImage: 'Upload your own',
  replaceImage: 'Replace',
  name: 'Name',
  nameHint: 'You will call the agent by this name in chats: @{{name}}',
  nameExample: 'Kitty',
  description: 'Description',
  descriptionPlaceholder: 'Who it is and what it is for, like “reviews code”',
  instructions: 'Instructions',
  optional: 'optional',
  instructionsPlaceholder:
    'How the agent works and talks, what it may and may not do',
  runtime: 'Runtime',
  chooseRuntime: 'Choose',
  offline: '{{name}} · offline',
  claudePermissions:
    'What you allowed Claude Code on this machine is allowed to the agent too: it won’t ask about that.',
  codexPermissions:
    'What you allowed Codex on this machine is allowed to the agent too. It can read any file without asking.',
  access: 'Access',
  accessAsk: 'Ask first',
  accessAuto: 'Decides itself',
  accessAskNote: 'The agent will ask you before commands and edits.',
  accessAutoNote: 'The agent will ask only about what it finds dangerous.',
  accessAskChanged: 'This works at once.',
  codexStops: 'Codex will stop what it is doing, and you can continue it.',
  accessAutoChanged:
    'This works at once, but open requests will wait for your answer.',
  accessAutoTitle: 'Let the agent decide itself?',
  accessAutoWarning:
    'It will be able to change files and run commands on the machine without your answer. It can make a mistake and delete something you need.',
  accessAutoConfirm: 'Allow',
  folders: 'Folders',
  folderPlaceholder: '/home/me/project',
  folderPath: 'Full path on the machine',
  ownFolder: 'The agent’s own folder',
  ownFolderNote: 'Always available',
  addFolder: 'Add folder…',
  add: 'Add',
  removeFolder: 'Remove {{name}}',
  folderAdded: '{{folder}} is already added.',
  folderCovered: '{{folder}} is inside {{parent}}, which is already added.',
  foldersChanged: 'The new list works from the next message.',
  runtimeOutdated: 'Outdated',
  runtimeSignedOut: 'Signed out',
  runtimeFailed: 'Couldn’t check',
  runtimeNotInstalled: 'Not installed',
  noRuntimes: 'No machine with Claude Code or Codex',
  openMachines: 'Open machines',
  create: 'Create agent',
  save: 'Save',
  templates: 'Or start with an example',
  templateTexts: {
    reviewer: {
      name: 'Reviewer',
      description: 'Finds bugs in changes before they are merged',
      instructions:
        'Review changes like a careful colleague. Look for mistakes in logic, security and data handling first, then everything else. For each finding give the file, the line and a case where the code breaks. Don’t nitpick style, and don’t change the code yourself until asked.',
    },
    debugger: {
      name: 'Detective',
      description: 'Finds the cause of a bug instead of hiding it',
      instructions:
        'Reproduce the bug first, then find its cause and show the evidence. Don’t suggest a fix until the cause is confirmed. Fix it with the smallest change and add a test that fails without it.',
    },
    tester: {
      name: 'Tester',
      description: 'Writes tests for what really breaks',
      instructions:
        'Test behavior, not the structure of the code. Start with boundaries, errors and concurrent actions. Follow the test style the project already has. Run the tests when you finish and report honestly what failed.',
    },
    researcher: {
      name: 'Researcher',
      description: 'Studies a question and compares the options',
      instructions:
        'Look for answers in primary sources: documentation, code and specifications. Separate facts from assumptions and give links. Start with the conclusion, then explain how the options differ and what you couldn’t verify.',
    },
    writer: {
      name: 'Editor',
      description: 'Makes texts shorter and clearer',
      instructions:
        'Write simply and briefly. Keep the meaning and the author’s voice, remove jargon and repetition. Don’t make up facts: if something is missing, ask. Along with the text, briefly explain the main edits.',
    },
    planner: {
      name: 'Planner',
      description: 'Breaks a big task into clear steps',
      instructions:
        'Find out the goal and the limits first, and study what already exists. Suggest a plan of small steps, each of which can be checked. Name the risks and the decisions a person has to make. Don’t start working until the plan is approved.',
    },
  },
};
