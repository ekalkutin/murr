import type en from './machines-page.en';

export default {
  title: 'Машины',
  emptyTitle: 'Машин пока нет',
  emptyDescription: 'Здесь появятся машины, на которых работают агенты.',
  refreshFailed: 'Не удалось обновить статусы. Murr продолжает попытки.',
  add: 'Добавить машину',
  pairDescription:
    'Выполните эту команду в Ubuntu или WSL на компьютере, где будут работать агенты. Она установит Murr и привяжет машину.',
  waiting: 'Ждём машину. Код действует 10 минут.',
  codeExpired: 'Код больше не действует.',
  codeFailed: 'Не удалось получить код.',
  newCode: 'Получить новый код',
  pairedTitle: '«{{name}}» привязана',
  pairedOffline:
    'Murr запускается. Если машина не появится в сети через минуту, выполните на ней эту команду.',
  pairedOnline: 'Машина в сети.',
  copy: 'Скопировать команду',
  done: 'Готово',
  cancel: 'Отмена',
  online: 'В сети',
  unknownStatus: 'Статус неизвестен',
  offlineSince:
    'Не в сети с {{moment}}. Проверьте, что компьютер включён и Murr запущен.',
  neverSeen:
    'Ещё не подключалась. Выполните на ней ~/.local/bin/murr service install.',
  unpair: 'Отвязать',
  unpairMachine: 'Отвязать {{name}}',
  unpairTitle: 'Отвязать «{{name}}»?',
  unpairDescription:
    'Машина потеряет доступ к Murr. Чтобы вернуть её, понадобится новый код.',
} satisfies typeof en;
