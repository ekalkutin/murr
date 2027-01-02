import {
  ActionStatus,
  ApprovalOptionKind,
  MAIN_MEMORY_FILE,
  MessageDelivery,
  MessageStatus,
  RunFailureCode,
  RunStatus,
  type ApprovalDto,
  type McpServerDto,
  type QuestionDto,
} from '@murr/contracts/daemon/chats';
import { AvatarKind } from '@murr/contracts/server/agents';
import { LinkProblem, NoPathReason, type LinkFailure } from '@murr/link/client';

import type { ChatAgent } from '../model/chats-source';

import { MockChat } from './mock-chat';
import type { MockDaemon, Replies, WorkStep } from './mock-daemon';
import { mcpServersOf } from './mock-mcp';
import { MockMemory } from './mock-memory';
import { MockSkills } from './mock-skills';

export const Scenario = {
  Normal: 'normal',
  Streaming: 'streaming',
  Approval: 'approval',
  Questions: 'questions',
  Interrupted: 'interrupted',
  Undelivered: 'undelivered',
  UnknownDelivery: 'unknown-delivery',
  SessionLost: 'session-lost',
  PermissionsTightened: 'permissions-tightened',
  FolderTaken: 'folder-taken',
  Parallel: 'parallel',
  MachineOffline: 'machine-offline',
  NoDirectPath: 'no-direct-path',
  MachineOutdated: 'machine-outdated',
  ConnectionLost: 'connection-lost',
  RunFailed: 'run-failed',
  SendRejected: 'send-rejected',
  MemoryChanged: 'memory-changed',
  MemoryOutdated: 'memory-outdated',
  NoMcpServers: 'no-mcp-servers',
  NoChats: 'no-chats',
  NoAgents: 'no-agents',
  Loading: 'loading',
  LoadFailed: 'load-failed',
} as const;
export type Scenario = (typeof Scenario)[keyof typeof Scenario];

export type ScenarioData = {
  agents: ChatAgent[];
  chats: MockChat[];
  /** What the scenario shows first. */
  open: { agentId: string; chatId: string } | null;
  start?: (daemon: MockDaemon) => void;
  failure?: LinkFailure;
  /** The link is there at first and breaks after this time. */
  offlineAfterMs?: number;
  rejectsMessages?: boolean;
  memory?: MockMemory;
  skills?: MockSkills;
  mcpServers?: McpServerDto[];
  agentsLoading?: 'forever' | 'fails-once';
};

const MAIN_MACHINE = {
  id: '5b0c6d4e-8a43-4f0e-9a5e-0d2f6c1b7a01',
  name: 'Рабочий ноутбук',
  publicKey: '',
};
const SERVER_MACHINE = {
  id: '5b0c6d4e-8a43-4f0e-9a5e-0d2f6c1b7a02',
  name: 'Домашний сервер',
  publicKey: '',
};

const DEVELOPER: ChatAgent = {
  id: '7f1f2a10-3c55-4a36-8f0a-51f6a2c4d001',
  mainChatId: '00000000-0000-4000-9000-000000000001',
  name: 'Разработчик',
  description: 'Пишет код и тесты, следит за сборкой.',
  avatar: {
    kind: AvatarKind.Generated,
    shape: 'squircle',
    expression: 'curieux',
    color: 'bleu',
  },
  machine: MAIN_MACHINE,
};
const EDITOR: ChatAgent = {
  id: '7f1f2a10-3c55-4a36-8f0a-51f6a2c4d002',
  mainChatId: '00000000-0000-4000-9000-000000000002',
  name: 'Редактор',
  description: 'Правит тексты и документацию.',
  avatar: {
    kind: AvatarKind.Generated,
    shape: 'nuage',
    expression: 'heureux',
    color: 'violet',
  },
  machine: MAIN_MACHINE,
};
const ADMIN: ChatAgent = {
  id: '7f1f2a10-3c55-4a36-8f0a-51f6a2c4d003',
  mainChatId: '00000000-0000-4000-9000-000000000003',
  name: 'Администратор',
  description: 'Присматривает за сервером и резервными копиями.',
  avatar: {
    kind: AvatarKind.Generated,
    shape: 'hexagone',
    expression: 'attentif',
    color: 'vert',
  },
  machine: SERVER_MACHINE,
};
const AGENTS = [DEVELOPER, EDITOR, ADMIN];

let seededChats = 0;

/** The same ids every time, so that a link to a chat survives a reload. */
const seedChat = (
  agentId: string,
  title: string,
  { minutesAgo }: { minutesAgo: number },
): MockChat =>
  new MockChat(agentId, title, {
    minutesAgo,
    id: `00000000-0000-4000-8000-${String(++seededChats).padStart(12, '0')}`,
  });

const mainChat = (
  { id, mainChatId }: ChatAgent,
  { minutesAgo }: { minutesAgo: number },
): MockChat => new MockChat(id, '', { minutesAgo, id: mainChatId });

const openMainChat = ({ id, mainChatId }: ChatAgent): ScenarioData['open'] => ({
  agentId: id,
  chatId: mainChatId,
});

const DEPLOY_APPROVAL: Pick<ApprovalDto, 'title' | 'description' | 'options'> =
  {
    title: 'pnpm --filter @shop/api db:migrate',
    description:
      'Reason: Добавит в таблицу orders колонку delivered_at. Данные не изменятся.',
    options: [
      { id: 'reject', kind: ApprovalOptionKind.Reject, name: 'Запретить' },
      { id: 'once', kind: ApprovalOptionKind.Approve, name: 'Разрешить' },
    ],
  };

const EXPORT_QUESTIONS: QuestionDto[] = [
  {
    id: 'format',
    header: 'Формат',
    text: 'В каком формате выгружать заказы?',
    options: [
      { label: 'CSV', description: 'Откроется в Excel и Google Таблицах' },
      { label: 'JSON', description: 'Удобно забирать другой программой' },
    ],
    multiSelect: false,
    allowsOwnAnswer: true,
  },
  {
    id: 'fields',
    header: 'Поля',
    text: 'Что добавить в выгрузку кроме номера и суммы?',
    options: [
      { label: 'Состав заказа', description: null },
      { label: 'Адрес доставки', description: null },
      { label: 'Историю статусов', description: null },
    ],
    multiSelect: true,
    allowsOwnAnswer: false,
  },
  {
    id: 'notes',
    header: null,
    text: 'Есть ли что-то ещё, что мне стоит учесть?',
    options: [],
    multiSelect: false,
    allowsOwnAnswer: true,
  },
];

const LONG_REPLY = `Разобрался. Фильтр терялся, потому что страница хранила его в состоянии компонента, а переход на карточку заказа этот компонент размонтирует.

Что я сделал:

1. Перенёс фильтр в адрес: \`/orders?status=paid\`.
2. Убрал локальное состояние из \`orders-page.tsx\`.
3. Добавил тест на возврат со страницы заказа.

\`\`\`ts
const [params, setParams] = useSearchParams();
const status = params.get('status') ?? 'all';
\`\`\`

| Проверка | Результат |
| --- | --- |
| Типы | без ошибок |
| Тесты | 48 из 48 |

Теперь ссылкой с фильтром можно ещё и **поделиться**.`;

export const replies: Replies = {
  toMessage: (text) => [
    { kind: 'think', ms: 1500 },
    { kind: 'act', title: 'Читаю src/pages/orders/orders-page.tsx', ms: 1100 },
    { kind: 'act', title: 'Ищу, где ещё используется фильтр', ms: 900 },
    {
      kind: 'say',
      text: `Понял задачу: «${text.trim().split('\n')[0]?.slice(0, 80)}». Смотрю, что для этого нужно.`,
    },
    { kind: 'act', title: 'Запускаю pnpm test', ms: 1800 },
    { kind: 'say', text: LONG_REPLY },
  ],
  toContinue: () => [
    { kind: 'think', ms: 1200 },
    { kind: 'say', text: 'Продолжаю с того места, где остановился.' },
    { kind: 'act', title: 'Запускаю pnpm test', ms: 1800 },
    { kind: 'say', text: 'Готово: правки на месте, все 48 тестов проходят.' },
  ],
  toApproval: (isApproved) =>
    isApproved
      ? [
          { kind: 'act', title: 'Применяю миграцию', ms: 1600 },
          {
            kind: 'say',
            text: 'Миграция применена, колонка `delivered_at` появилась. Данные на месте.',
          },
        ]
      : [
          { kind: 'think', ms: 900 },
          {
            kind: 'say',
            text: 'Хорошо, базу не трогаю. Миграция лежит в `migrations/0042_delivered_at.sql`, запустите её, когда будет удобно.',
          },
        ],
  toAnswers: (isSkipped) => [
    { kind: 'think', ms: 1000 },
    {
      kind: 'say',
      text: isSkipped
        ? 'Тогда решу сам: сделаю CSV с номером, суммой и составом заказа.'
        : 'Спасибо, этого достаточно. Делаю выгрузку по вашим ответам.',
    },
    { kind: 'act', title: 'Пишу src/export/orders-export.ts', ms: 1500 },
    { kind: 'say', text: 'Выгрузка готова: кнопка появилась над списком.' },
  ],
};

const STREAMED_WORK: WorkStep[] = [
  { kind: 'think', ms: 1500 },
  { kind: 'act', title: 'Читаю src/pages/orders/orders-page.tsx', ms: 1400 },
  { kind: 'say', text: [LONG_REPLY, LONG_REPLY].join('\n\n') },
];

const readChats = (): MockChat[] => {
  const developer = mainChat(DEVELOPER, { minutesAgo: 75 });
  developer.startRun();
  developer.accountMessage('Привет! С чего сегодня начнём?');
  developer.agentMessage(
    'Доброе утро. Сборка зелёная, но в списке заказов теряется фильтр. Могу начать с него.',
  );
  developer.setRunStatus(RunStatus.Completed);
  developer.startRun();
  developer.accountMessage('Давай. А что ещё в очереди?');
  developer.agentMessage(
    'Ещё обновление библиотеки платежей и дата доставки в карточке заказа. Под каждое дело удобно завести отдельный чат.',
  );
  developer.setRunStatus(RunStatus.Completed);
  developer.markRead();

  const editor = mainChat(EDITOR, { minutesAgo: 320 });
  editor.startRun();
  editor.accountMessage('Пиши короче и без канцелярита.');
  editor.agentMessage('Понял. Так и буду писать во всех текстах.');
  editor.setRunStatus(RunStatus.Completed);
  editor.markRead();

  const filters = seedChat(DEVELOPER.id, 'Фильтры в списке заказов', {
    minutesAgo: 190,
  });
  filters.startRun();
  filters.accountMessage(
    'Когда возвращаюсь из карточки заказа, фильтр в списке сбрасывается. Почини, пожалуйста.',
  );
  filters.agentMessage('Сейчас посмотрю, где он хранится.');
  filters.action(
    'Читаю src/pages/orders/orders-page.tsx',
    ActionStatus.Completed,
  );
  filters.action('Ищу useState в src/pages/orders', ActionStatus.Completed);
  filters.action('Меняю orders-page.tsx', ActionStatus.Completed);
  filters.action('Запускаю pnpm test', ActionStatus.Failed);
  filters.action('Запускаю pnpm test', ActionStatus.Completed);
  filters.agentMessage(LONG_REPLY);
  filters.setRunStatus(RunStatus.Completed);
  filters.startRun();
  filters.accountMessage('Отлично, спасибо!');
  filters.agentMessage('Пожалуйста. Если заметите что-то ещё, пишите.');
  filters.setRunStatus(RunStatus.Completed);
  filters.markRead();

  const payments = seedChat(DEVELOPER.id, 'Обновить библиотеку платежей', {
    minutesAgo: 45,
  });
  payments.startRun();
  payments.accountMessage('Обнови библиотеку платежей до последней версии.');
  payments.markRead();
  payments.agentMessage(
    'Обновил до 9.2. Поменялось имя одного параметра, я поправил его в трёх местах.',
  );
  payments.setRunStatus(RunStatus.Completed);

  const release = seedChat(EDITOR.id, 'Заметки к выпуску 2.4', {
    minutesAgo: 300,
  });
  release.startRun();
  release.accountMessage('Собери заметки к выпуску 2.4 по истории коммитов.');
  release.agentMessage(
    'Готово. Выделил три главных изменения, остальное сложил в короткий список.',
  );
  release.setRunStatus(RunStatus.Completed);

  const backups = mainChat(ADMIN, { minutesAgo: 3000 });
  backups.startRun();
  backups.accountMessage('Проверь, что резервные копии делаются каждый день.');
  backups.agentMessage('Да, за последние 30 дней пропусков нет.');
  backups.setRunStatus(RunStatus.Completed);
  backups.markRead();

  const icons = seedChat(DEVELOPER.id, 'Иконки для мобильной версии', {
    minutesAgo: 4000,
  });
  icons.startRun();
  icons.accountMessage('Собери иконки для мобильной версии.');
  icons.agentMessage('Готово, все размеры лежат в public/icons.');
  icons.setRunStatus(RunStatus.Completed);
  icons.markRead();
  icons.archive();

  return [developer, editor, filters, payments, release, backups, icons];
};

const longChat = (): MockChat => {
  const chat = seedChat(DEVELOPER.id, 'Перевод страниц на новую сетку', {
    minutesAgo: 1500,
  });
  for (let page = 1; page <= 16; page++) {
    chat.startRun();
    chat.accountMessage(`Переведи на новую сетку страницу №${page}.`);
    chat.agentMessage(
      `Страница №${page} переведена. Отступы совпадают с макетом, на телефоне колонки складываются в одну.`,
    );
    chat.setRunStatus(RunStatus.Completed);
  }
  chat.markRead();
  return chat;
};

const migrationChat = (minutesAgo = 4): MockChat => {
  const chat = seedChat(DEVELOPER.id, 'Дата доставки в заказах', {
    minutesAgo,
  });
  chat.startRun();
  chat.accountMessage('Добавь в заказ дату доставки и покажи её в карточке.');
  chat.agentMessage(
    'Начну с базы: нужна новая колонка. Потом добавлю дату в карточку.',
  );
  chat.action('Читаю src/orders/schema.ts', ActionStatus.Completed);
  chat.action('Пишу migrations/0042_delivered_at.sql', ActionStatus.Completed);
  return chat;
};

const MAIN_NOTES = `# Кратко

- Отвечать по-русски и коротко, сначала вывод.
- Перед коммитом запускать тесты и проверку типов.
- Сборку смотреть в CI, локально она идёт 12 минут.

# Темы

- \`release-notes.md\` — как оформляем список изменений.
- \`shop-database.md\` — миграции и копии базы магазина.
`;

const createMemory = (noteBeforeSave?: string): MockMemory => {
  const agentId = DEVELOPER.id;
  const main = { agentId, file: MAIN_MEMORY_FILE };
  return new MockMemory(
    [
      { ...main, text: MAIN_NOTES },
      {
        agentId,
        file: 'release-notes.md',
        text: '- Сначала то, что заметит пользователь.\n- Номер задачи в скобках в конце строки.\n',
      },
      {
        agentId,
        file: 'shop-database.md',
        text: '- Перед миграцией делаем копию.\n- Таблицу заказов меняем ночью.\n',
      },
    ],
    noteBeforeSave ? { ...main, text: noteBeforeSave } : undefined,
  );
};

/** The first chat is the one the scenario shows. */
const withChat = (
  chat: MockChat,
  rest: Partial<ScenarioData> = {},
): ScenarioData => ({
  agents: AGENTS,
  chats: [chat, ...readChats()],
  open: { agentId: chat.agentId, chatId: chat.id },
  ...rest,
});

const unreachable = (failure: LinkFailure): ScenarioData => ({
  agents: AGENTS,
  chats: readChats(),
  open: openMainChat(DEVELOPER),
  failure,
});

const SCENARIOS: Record<Scenario, () => ScenarioData> = {
  [Scenario.Normal]: () => {
    const chats = readChats();
    return {
      agents: AGENTS,
      chats: [...chats, longChat()],
      open: openMainChat(DEVELOPER),
    };
  },
  [Scenario.Streaming]: () => {
    const chat = seedChat(DEVELOPER.id, 'Почему теряется фильтр', {
      minutesAgo: 1,
    });
    chat.startRun();
    chat.accountMessage('Разберись, почему теряется фильтр, и исправь.');
    return withChat(chat, {
      start: (daemon) => daemon.work(chat, STREAMED_WORK),
    });
  },
  [Scenario.Approval]: () => {
    const chat = migrationChat();
    chat.approval(DEPLOY_APPROVAL);
    chat.setRunStatus(RunStatus.Waiting);
    chat.markRead();
    return withChat(chat);
  },
  [Scenario.Questions]: () => {
    const chat = seedChat(DEVELOPER.id, 'Выгрузка заказов', {
      minutesAgo: 3,
    });
    chat.startRun();
    chat.accountMessage('Сделай выгрузку заказов.');
    chat.agentMessage('Прежде чем начать, уточню несколько вещей.');
    chat.questionForm(EXPORT_QUESTIONS);
    chat.setRunStatus(RunStatus.Waiting);
    chat.markRead();
    return withChat(chat);
  },
  [Scenario.Interrupted]: () => {
    const chat = migrationChat(9);
    chat.action('Запускаю pnpm test', ActionStatus.Cancelled);
    chat.agentMessage(
      'Колонка готова, осталось показать дату в',
      MessageStatus.Unfinished,
    );
    chat.setRunStatus(RunStatus.Interrupted);
    chat.markRead();
    return withChat(chat);
  },
  [Scenario.Undelivered]: () => {
    const chat = migrationChat(12);
    chat.agentMessage('Колонка готова, приступаю к карточке.');
    chat.accountMessage(
      'Дату показывай только у доставленных заказов.',
      MessageDelivery.Undelivered,
    );
    chat.setRunStatus(RunStatus.Cancelled);
    chat.markRead();
    return withChat(chat);
  },
  [Scenario.UnknownDelivery]: () => {
    const chat = migrationChat(12);
    chat.agentMessage('Колонка готова, приступаю к карточке.');
    chat.accountMessage(
      'И удали старую колонку shipped.',
      MessageDelivery.Unknown,
    );
    chat.setRunStatus(RunStatus.Interrupted);
    chat.markRead();
    return withChat(chat);
  },
  [Scenario.SessionLost]: () => {
    const chat = migrationChat(70);
    chat.agentMessage('Колонка готова, дата видна в карточке.');
    chat.setRunStatus(RunStatus.Completed);
    chat.startRun();
    chat.accountMessage('Теперь покажи её и в общем списке.');
    chat.sessionLost();
    chat.agentMessage(
      'Добавил дату в список. Формат взял такой же, как в карточке.',
    );
    chat.setRunStatus(RunStatus.Completed);
    chat.markRead();
    return withChat(chat);
  },
  [Scenario.PermissionsTightened]: () => {
    const chat = migrationChat(20);
    chat.agentMessage('Колонка готова, тесты гоняю в фоне.');
    chat.setRunStatus(RunStatus.Completed);
    chat.workStopped();
    chat.startRun();
    chat.accountMessage('Запусти их ещё раз.');
    chat.action('Запускаю pnpm test', ActionStatus.Cancelled);
    chat.setRunStatus(
      RunStatus.Failed,
      null,
      RunFailureCode.PermissionsTightened,
    );
    chat.markRead();
    return withChat(chat);
  },
  [Scenario.FolderTaken]: () => {
    const chat = migrationChat(20);
    chat.agentMessage('Колонка готова, сервер работает в фоне.');
    chat.setRunStatus(RunStatus.Completed);
    chat.startRun();
    chat.accountMessage('Теперь обнови описание.');
    chat.workStopped();
    chat.agentMessage('Обновил. Сервер придётся запустить ещё раз.');
    chat.setRunStatus(RunStatus.Completed);
    chat.markRead();
    return withChat(chat);
  },
  [Scenario.Parallel]: () => {
    const chat = migrationChat(5);
    chat.markRead();
    const other = seedChat(DEVELOPER.id, 'Ускорить сборку', {
      minutesAgo: 8,
    });
    other.startRun();
    other.accountMessage('Сборка идёт четыре минуты. Ускорь, если получится.');
    other.action('Замеряю шаги сборки', ActionStatus.Running);
    return withChat(chat, {
      chats: [chat, other, ...readChats()],
      start: (daemon) => {
        daemon.work(chat, [{ kind: 'think', ms: 20_000 }, ...STREAMED_WORK]);
        daemon.work(other, [{ kind: 'think', ms: 600_000 }]);
      },
    });
  },
  [Scenario.MachineOffline]: () =>
    unreachable({ problem: LinkProblem.MachineOffline }),
  [Scenario.NoDirectPath]: () =>
    unreachable({
      problem: LinkProblem.NoDirectPath,
      reason: NoPathReason.DeviceNatStrict,
      machineUdpPort: null,
      isLocalNetworkDenied: false,
    }),
  [Scenario.MachineOutdated]: () =>
    unreachable({ problem: LinkProblem.MachineOutdated }),
  [Scenario.ConnectionLost]: () => {
    const chat = migrationChat();
    return withChat(chat, {
      failure: { problem: LinkProblem.ChannelLost },
      offlineAfterMs: 2500,
      start: (daemon) =>
        daemon.work(chat, [{ kind: 'think', ms: 12_000 }, ...STREAMED_WORK]),
    });
  },
  [Scenario.RunFailed]: () => {
    const chat = migrationChat(6);
    chat.setRunStatus(
      RunStatus.Failed,
      'Claude Code: закончился лимит запросов, он обновится в 18:00.',
    );
    chat.markRead();
    return withChat(chat);
  },
  [Scenario.SendRejected]: () => {
    const chats = readChats();
    return {
      agents: AGENTS,
      chats,
      open: openMainChat(DEVELOPER),
      rejectsMessages: true,
    };
  },
  [Scenario.MemoryChanged]: () => ({
    agents: AGENTS,
    chats: readChats(),
    open: openMainChat(DEVELOPER),
    memory: createMemory(
      `${MAIN_NOTES}- \`deploy.md\` — выкладка по вторникам и четвергам.\n`,
    ),
  }),
  [Scenario.MemoryOutdated]: () => ({
    agents: AGENTS,
    chats: readChats(),
    open: openMainChat(DEVELOPER),
    memory: undefined,
    skills: undefined,
    mcpServers: undefined,
  }),
  [Scenario.NoMcpServers]: () => ({
    agents: AGENTS,
    chats: readChats(),
    open: openMainChat(DEVELOPER),
    mcpServers: [],
  }),
  [Scenario.NoChats]: () => ({
    agents: AGENTS,
    chats: [],
    open: openMainChat(DEVELOPER),
  }),
  [Scenario.NoAgents]: () => ({ agents: [], chats: [], open: null }),
  [Scenario.Loading]: () => ({
    agents: AGENTS,
    chats: [],
    open: null,
    agentsLoading: 'forever',
  }),
  [Scenario.LoadFailed]: () => ({
    agents: AGENTS,
    chats: readChats(),
    open: null,
    agentsLoading: 'fails-once',
  }),
};

export const createScenario = (scenario: Scenario): ScenarioData => {
  seededChats = 0;
  return {
    memory: createMemory(),
    skills: new MockSkills(DEVELOPER.id),
    mcpServers: mcpServersOf(DEVELOPER.id),
    ...SCENARIOS[scenario](),
  };
};
