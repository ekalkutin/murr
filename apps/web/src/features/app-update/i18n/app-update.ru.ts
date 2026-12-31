import type en from './app-update.en';

export default {
  title: 'Обновления',
  currentVersion: 'Murr {{version}}',
  automaticChecks: 'Проверять автоматически',
  check: 'Проверить обновления',
  install: 'Перезапустить и обновить',
  later: 'Позже',
  checking: 'Проверяем обновления…',
  upToDate: 'Установлена последняя версия.',
  downloading: 'Загружаем версию {{version}}: {{percent}}%',
  ready: 'Версия {{version}} готова к установке',
  error: 'Не удалось обновить Murr. Проверьте сеть и повторите попытку.',
} satisfies typeof en;
