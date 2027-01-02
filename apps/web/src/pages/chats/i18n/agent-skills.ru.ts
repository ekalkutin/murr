import type en from './agent-skills.en';

export default {
  list: 'Добавлены здесь',
  loading: 'Загружаем Skills',
  add: 'Добавить',
  ownSkillsNote:
    'Ваши личные skills и skills проектов тоже работают, но здесь не показаны.',
  emptyTitle: 'Пока нет skills',
  emptyText:
    'Skill учит агента новой задаче. Добавьте его по ссылке на GitHub.',
  backToSkills: 'Ко всем skills',
  cancel: 'Отмена',
  back: 'Назад',

  newSkill: 'Новый skill',
  link: 'Ссылка на GitHub',
  linkHint: 'На репозиторий, папку или SKILL.md. Закрытые не подойдут.',
  find: 'Найти',
  finding: 'Ищем. Может занять до пяти минут.',
  found: 'Найдено skills: {{count}}',
  filter: 'Найти по имени',
  nothingMatches: 'Ничего не подходит',
  isAdded: 'добавлен',

  previewLoading: 'Загружаем skill',
  files: 'Файлы: {{count}}',
  script: 'скрипт',
  showFiles: 'Показать файлы',
  fileLoading: 'Загружаем файл',
  notShown: 'Это не текст или файл больше {{size}}.',
  install: 'Установить',
  installing: 'Устанавливаем…',
  alreadyAdded: 'У агента уже есть этот skill.',
  nameTaken: 'У агента есть другой «{{name}}». Сначала удалите его.',
  installed: 'Работает со следующего сообщения',

  allowedTools: 'Claude Code сможет делать без вопроса:',
  hooks: 'Claude Code будет сам запускать команды из «hooks» в SKILL.md.',

  remove: 'Удалить',
  removeTitle: 'Удалить {{name}}?',
  removeText: 'Агент перестанет им пользоваться со следующего сообщения.',

  outdatedText:
    'Он ещё не умеет показывать Skills. Выполните там «murr update».',
  unavailableTitle: 'Skills не открылись',
  notInstalled: 'Не установлено. {{reason}}',
  notRemoved: 'Не удалено. {{reason}}',
  reasonLinkInvalid:
    'Ссылка не подходит. Нужна на репозиторий, папку или SKILL.md в ветке или теге, не на коммит.',
  reasonSourceNotFound: 'Там ничего нет, или репозиторий закрытый.',
  reasonSourceUnavailable: 'GitHub не ответил. Попробуйте ещё раз.',
  reasonSourceTooLarge: 'Репозиторий слишком большой.',
  reasonNotFound: 'Там нет SKILL.md с именем и описанием.',
  reasonTooLarge: 'Skill слишком большой.',
  reasonUnsafe: 'В skill есть опасные ссылки или имена файлов.',
  reasonNameTaken:
    'У агента есть другой skill с этим именем. Сначала удалите его.',
  reasonFull: 'У агента уже {{count}} skills. Удалите лишний.',
  reasonUnreadable: 'На месте папки для skills на машине ссылка или файл.',
  reasonAgentNotFound: 'Машина ещё не знает этого агента. Попробуйте ещё раз.',
  reasonStorage: 'Машина не смогла записать, возможно, диск заполнен.',
  reasonOutdated: 'На машине старый Murr. Выполните там «murr update».',
  reasonOther: 'Машина отказала. Попробуйте ещё раз.',
} satisfies typeof en;
