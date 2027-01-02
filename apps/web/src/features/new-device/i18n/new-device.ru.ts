import type en from './new-device.en';

export default {
  title: 'Новый вход в аккаунт',
  unknownDevice: 'Неизвестное устройство',
  mine: 'Это я',
  notMine: 'Это не я',
  confirmTitle: 'Отключить остальные устройства?',
  confirmDescription:
    'Вход останется только здесь. Кто знает пароль, сможет войти снова, а сменить пароль в Murr пока нельзя.',
  cancel: 'Отмена',
  disconnect: 'Отключить',
  doneTitle: 'Остальные устройства отключены',
  doneDescription:
    'Кто знает пароль, сможет войти снова. Тогда вы увидите новое уведомление.',
  close: 'Понятно',
} satisfies typeof en;
