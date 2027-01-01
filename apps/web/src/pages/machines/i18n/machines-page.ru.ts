import type en from './machines-page.en';

export default {
  title: 'Машины',
  emptyTitle: 'Машин пока нет',
  emptyDescription: 'Здесь появятся машины, на которых работают агенты.',
  loadFailed: 'Не удалось загрузить машины. Попробуйте ещё раз.',
  add: 'Добавить машину',
  pairDescription:
    'Выполните эту команду на компьютере, где будут работать агенты.',
  waiting: 'Ждём машину. Код действует 10 минут.',
  codeExpired: 'Код больше не действует.',
  codeFailed: 'Не удалось получить код.',
  newCode: 'Получить новый код',
  pairedTitle: '«{{name}}» привязана',
  pairedOffline: 'Запустите на ней Murr, чтобы машина появилась в сети.',
  pairedOnline: 'Машина в сети.',
  copy: 'Скопировать команду',
  done: 'Готово',
  cancel: 'Отмена',
  online: 'В сети',
  offlineSince:
    'Не в сети с {{moment}}. Проверьте, что компьютер включён и Murr запущен.',
  neverSeen: 'Ещё не подключалась. Запустите на ней murr start.',
  unpair: 'Отвязать',
  unpairMachine: 'Отвязать {{name}}',
  unpairTitle: 'Отвязать «{{name}}»?',
  unpairDescription:
    'Машина потеряет доступ к Murr. Чтобы вернуть её, понадобится новый код.',
  unpairFailed: 'Не удалось отвязать машину. Попробуйте ещё раз.',
} satisfies typeof en;
