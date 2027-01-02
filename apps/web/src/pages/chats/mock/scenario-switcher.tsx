import { FlaskConicalIcon } from 'lucide-react';
import type React from 'react';
import { generatePath, useNavigate } from 'react-router';

import { Button } from '@murr/ui/primitives/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@murr/ui/primitives/dropdown-menu';

import { Routes } from '../../../shared/config';
import { useLanguage, type Locale } from '../../../shared/i18n';

import { startScenario } from './mock-session';
import { Scenario } from './scenarios';

/** Apart from the other messages, so that they stay out of the release too. */
const LABELS: Record<Locale, Record<Scenario | 'title', string>> = {
  en: {
    title: 'Scenario',
    [Scenario.Normal]: 'Normal chat',
    [Scenario.Streaming]: 'The agent is writing',
    [Scenario.Approval]: 'Permission request',
    [Scenario.Questions]: 'Questions from the agent',
    [Scenario.Interrupted]: 'Interrupted by a restart',
    [Scenario.Undelivered]: 'Message not delivered',
    [Scenario.UnknownDelivery]: 'Delivery unknown',
    [Scenario.SessionLost]: 'Session lost',
    [Scenario.PermissionsTightened]: 'Stopped to ask for permission',
    [Scenario.FolderTaken]: 'A folder was taken away',
    [Scenario.Parallel]: 'Parallel chats',
    [Scenario.Offline]: 'No direct connection',
    [Scenario.ConnectionLost]: 'Connection lost in a chat',
    [Scenario.RunFailed]: 'Run failed',
    [Scenario.SendRejected]: 'The machine rejects messages',
    [Scenario.NoChats]: 'No chats',
    [Scenario.NoAgents]: 'No agents',
    [Scenario.Loading]: 'Endless loading',
    [Scenario.LoadFailed]: 'Loading failed',
  },
  ru: {
    title: 'Сценарий',
    [Scenario.Normal]: 'Обычный чат',
    [Scenario.Streaming]: 'Агент пишет ответ',
    [Scenario.Approval]: 'Запрос разрешения',
    [Scenario.Questions]: 'Вопросы от агента',
    [Scenario.Interrupted]: 'Прервано перезапуском',
    [Scenario.Undelivered]: 'Сообщение не доставлено',
    [Scenario.UnknownDelivery]: 'Доставка неизвестна',
    [Scenario.SessionLost]: 'Сессия потеряна',
    [Scenario.PermissionsTightened]: 'Остановлен, чтобы спрашивать',
    [Scenario.FolderTaken]: 'У агента забрали папку',
    [Scenario.Parallel]: 'Параллельные чаты',
    [Scenario.Offline]: 'Нет прямого соединения',
    [Scenario.ConnectionLost]: 'Связь пропала в чате',
    [Scenario.RunFailed]: 'Ошибка в работе',
    [Scenario.SendRejected]: 'Машина не принимает сообщения',
    [Scenario.NoChats]: 'Нет чатов',
    [Scenario.NoAgents]: 'Нет агентов',
    [Scenario.Loading]: 'Бесконечная загрузка',
    [Scenario.LoadFailed]: 'Ошибка загрузки',
  },
};

type Props = {
  current: Scenario;
};

export const ScenarioSwitcher: React.FC<Props> = (props) => {
  const { current } = props;
  const { locale } = useLanguage();
  const navigate = useNavigate();
  const labels = LABELS[locale];

  const choose = (scenario: Scenario) => {
    const { open } = startScenario(scenario);
    void navigate(open ? generatePath(Routes.Chat, open) : Routes.Chats);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant='outline'
            size='sm'
            data-testid='scenario-switcher'
            className='shrink-0 rounded-full border-dashed'
            aria-label={`${labels.title}: ${labels[current]}`}
          />
        }
      >
        <FlaskConicalIcon />
        <span className='max-sm:hidden'>{labels[current]}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-72'>
        <DropdownMenuRadioGroup value={current} onValueChange={choose}>
          {Object.values(Scenario).map((scenario) => (
            <DropdownMenuRadioItem
              key={scenario}
              value={scenario}
              closeOnClick
              // Also starts the current one over.
              onClick={() => scenario === current && choose(scenario)}
            >
              {labels[scenario]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
