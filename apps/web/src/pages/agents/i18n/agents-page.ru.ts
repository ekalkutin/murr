import type en from './agents-page.en';

export default {
  title: 'Агенты',
  emptyTitle: 'Агентов пока нет',
  emptyDescription: 'Создайте первого и поручите ему работу на своей машине.',
  scene: 'Кошка работает за ноутбуком в лунном свете',
  refreshFailed: 'Не удалось обновить список. Попробуйте открыть его заново.',
  create: 'Создать агента',
  noRuntime: 'Нет runtime',
  actions: 'Действия с агентом «{{name}}»',
  edit: 'Изменить',
  delete: 'Удалить',
  deleteTitle: 'Удалить «{{name}}»?',
  deleteDescription:
    'Вместе с ним безвозвратно исчезнут все его чаты и личная папка со всеми файлами. Добавленные папки проектов останутся.',
  cancel: 'Отмена',
} satisfies typeof en;
