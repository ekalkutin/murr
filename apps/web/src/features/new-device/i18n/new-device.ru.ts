import type en from './new-device.en';

export default {
  title: 'Новый вход в аккаунт',
  unknownDevice: 'Неизвестное устройство',
  mine: 'Это я',
  notMine: 'Это не я',
  confirmTitle: 'Отключить остальные устройства?',
  confirmDescription:
    'Кто знает пароль, сможет войти снова. Сменить его пока нельзя.',
  cancel: 'Отмена',
  disconnect: 'Отключить',
  doneTitle: 'Остальные устройства отключены',
  doneDescription:
    'Кто знает пароль, сможет войти снова. Тогда вы увидите новое уведомление.',
  close: 'Понятно',
  endedTitle: 'Вас отключали с другого устройства',
  endedDescription: 'Не вы? Выйдите на всех устройствах.',
  openSettings: 'Открыть настройки',
} satisfies typeof en;
