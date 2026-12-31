import type en from './error-page.en';

export default {
  connection: {
    title: 'Не удалось открыть Murr',
    description: 'Проверьте соединение и попробуйте ещё раз.',
  },
  unexpected: {
    title: 'Что-то пошло не так',
    description: 'Попробуйте открыть Murr ещё раз.',
  },
  retry: 'Попробовать ещё раз',
} satisfies typeof en;
