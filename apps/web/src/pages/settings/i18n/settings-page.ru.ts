import type en from './settings-page.en';

export default {
  title: 'Настройки',
  close: 'Закрыть настройки',
  general: 'Основные',
  account: 'Аккаунт',
  theme: 'Тема',
  themeDescription: 'Как Murr выглядит на этом устройстве.',
  lightTheme: 'Светлая',
  darkTheme: 'Тёмная',
  systemSetting: 'Как в системе',
  language: 'Язык',
  languageDescription: 'Язык интерфейса на этом устройстве.',
  email: 'Электронная почта',
  session: 'Сеанс',
  sessionDescription: 'Выйти из Murr на этом устройстве.',
  signOut: 'Выйти',
  allDevices: 'Выйти на всех устройствах',
  allDevicesDescription: 'И на этом тоже. Агенты продолжат работать.',
  signOutEverywhere: 'Выйти везде',
  signOutEverywhereTitle: 'Выйти на всех устройствах?',
  signOutEverywhereDescription:
    'Везде, и здесь тоже, придётся войти заново. Кто знает пароль, сможет войти снова.',
  cancel: 'Отмена',
  signOutFailed: 'Не удалось выйти. Попробуйте ещё раз.',
} satisfies typeof en;
