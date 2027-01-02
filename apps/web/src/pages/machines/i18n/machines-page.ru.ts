import type en from './machines-page.en';

export default {
  title: 'Машины',
  emptyTitle: 'Машин пока нет',
  emptyDescription: 'Здесь появятся машины, на которых работают агенты.',
  refreshFailed: 'Не удалось обновить статусы. Пробуем ещё раз.',
  add: 'Добавить машину',
  pairDescription:
    'Выполните эту команду в Ubuntu или WSL на компьютере, где будут работать агенты.',
  waiting: 'Ждём машину. Код действует 10 минут.',
  codeExpired: 'Код больше не действует.',
  codeFailed: 'Не удалось получить код.',
  newCode: 'Получить новый код',
  pairedTitle: '«{{name}}» привязана',
  pairedOffline:
    'Подключаемся. Если прошло больше минуты, выполните на машине эту команду.',
  pairedOnline: 'Машина в сети.',
  copy: 'Скопировать команду',
  done: 'Готово',
  cancel: 'Отмена',
  online: 'В сети',
  updating: 'Обновляется…',
  updateFailed: 'Не удалось обновить.',
  unknownStatus: 'Статус неизвестен',
  offlineSince: 'Не в сети с {{moment}}',
  neverSeen: 'Ещё не подключалась.',
  howToFix: 'Как исправить',
  runOnMachine: 'Выполните на этой машине',
  actions: 'Действия с {{name}}',
  unpair: 'Отвязать',
  unpairTitle: 'Отвязать «{{name}}»?',
  unpairDescription: 'Чтобы вернуть машину, понадобится новый код.',
} satisfies typeof en;
