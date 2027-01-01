import {
  AgentStatus,
  MAIN_THREAD_ID,
  MessageAuthor,
  type Agent,
  type AgentThread,
} from './agent';

export const mockAgents: Agent[] = [
  {
    id: 'lyra',
    name: 'Lyra',
    role: 'Продуктовая аналитика',
    look: { shape: 'cercle', color: '#3b93f0', expression: 'curieux' },
  },
  {
    id: 'ruby',
    name: 'Ruby',
    role: 'Маркетинг и тексты',
    look: { shape: 'goutte', color: '#e8483f', expression: 'heureux' },
  },
  {
    id: 'ember',
    name: 'Ember',
    role: 'Разработка',
    look: { shape: 'capsule', color: '#f08a24', expression: 'attentif' },
  },
  {
    id: 'vera',
    name: 'Vera',
    role: 'Поддержка клиентов',
    look: { shape: 'nuage', color: '#3ecf8e', expression: 'neutre' },
  },
  {
    id: 'nyx',
    name: 'Nyx',
    role: 'Безопасность',
    look: { shape: 'fantome', color: '#8b5cf6', expression: 'mefiant' },
  },
  {
    id: 'sol',
    name: 'Sol',
    role: 'Дизайн интерфейсов',
    look: { shape: 'meduse', color: '#f0b429', expression: 'excite' },
  },
  {
    id: 'iris',
    name: 'Iris',
    role: 'Исследования',
    look: { shape: 'losange', color: '#e152b0', expression: 'timide' },
  },
];

const HOUR_MS = 3_600_000;
const hoursAgo = (hours: number) => Date.now() - hours * HOUR_MS;

const mainThread = (
  hours: number,
  ...lines: [author: 'user' | 'agent', text: string][]
): AgentThread => ({
  id: MAIN_THREAD_ID,
  title: null,
  draft: '',
  updatedAt: hoursAgo(hours),
  messages: lines.map(([author, text], index) => ({
    id: `mock-${index}`,
    author,
    text,
  })),
});

const { User, Agent: Reply } = MessageAuthor;

export const mockThreads: Record<string, AgentThread[]> = {
  lyra: [
    mainThread(
      1,
      [User, 'Посмотри, как идут регистрации за последние пять дней.'],
      [
        Reply,
        'За пять дней зарегистрировались 128 человек, 41 из них создал первую задачу. Больше всего людей уходит с пустого экрана проекта.\n\nПредлагаю автоматически создавать демонстрационный проект после регистрации и сразу предлагать добавить задачу. Это может сократить путь до получения первой ценности продукта.\n\nИстория наблюдений пока составляет пять дней, выборка маленькая, а у сегодняшних регистраций ещё не закончилось окно конверсии. Оценивать устойчивый рост и retention пока рано.\n\n**Главная метрика на ближайший этап — доля новых пользователей, создавших первую задачу за 24 часа после регистрации, независимо от порядка остальных действий.**',
      ],
    ),
    {
      id: 'lyra-retention',
      title: 'Retention за декабрь',
      draft: '',
      updatedAt: hoursAgo(52),
      messages: [
        { id: 'mock-0', author: User, text: 'Собери когорты за декабрь.' },
        {
          id: 'mock-1',
          author: Reply,
          text: 'Готово. **На седьмой день возвращаются 23% пользователей**, лучше всего держится когорта из рассылки.',
        },
      ],
    },
  ],
  ruby: [
    mainThread(3, [
      Reply,
      'Подготовила три варианта заголовка для главной:\n\n1. Агенты работают, вы отдыхаете\n2. Команда, которая не спит\n3. Делегируйте рутину кошкам\n\nМне больше нравится второй.',
    ]),
  ],
  ember: [
    mainThread(
      5,
      [User, 'Почему падает сборка?'],
      [
        Reply,
        'Тест входа ждёт старый код ошибки. Исправление готово в отдельной ветке, проверки прошли.',
      ],
    ),
  ],
  vera: [
    mainThread(0.3, [
      Reply,
      'Разобрала утренние обращения: 14 закрыла сама, 2 ждут вашего решения.',
    ]),
  ],
  nyx: [
    mainThread(0.1, [
      Reply,
      'Нашла ключ доступа, которым не пользовались 90 дней. Отозвать его сейчас или сначала предупредить команду?',
    ]),
  ],
};

export const mockStatuses: Record<string, AgentStatus> = {
  nyx: AgentStatus.Waiting,
};

export const mockScreenReply =
  'Снимок выделенной области получила.\n\n**Это демонстрационный ответ:** разбирать картинки я смогу, когда будет готов сервер.';

export const mockReplies = [
  'Поняла. Посмотрю данные и вернусь с выводами.\n\n**Это демонстрационный ответ:** настоящие агенты появятся, когда будет готов сервер.',
  'Сделала первый проход. Самое важное вынесла наверх, остальное можно отложить до следующей недели.\n\nЕсли всё подходит, начну с первого пункта.',
  'Хорошая мысль. Вижу два пути: быстрый, на день работы, и основательный, на неделю.\n\n**Я бы начала с быстрого**, чтобы проверить идею на живых людях.',
];
