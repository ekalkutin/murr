import type en from './errors.en';

export default {
  common: {
    connection: 'Не удалось связаться с Murr. Попробуйте ещё раз.',
    unexpected: 'Что-то пошло не так. Попробуйте ещё раз.',
    invalidValue: 'Проверьте это значение.',
  },
  identity: {
    emailRequired: 'Введите электронную почту.',
    emailTooLong: 'Не длиннее {{identity.emailMaxLength}} символов.',
    emailInvalid: 'Проверьте адрес электронной почты.',
    passwordRequired: 'Введите пароль.',
    passwordTooShort: 'Не короче {{identity.passwordMinLength}} символов.',
    passwordTooLong: 'Не длиннее {{identity.passwordMaxLength}} символов.',
    unauthenticated: 'Войдите, чтобы продолжить.',
    sessionEnded: 'Сеанс закончили с другого устройства. Войдите снова.',
    invalidCredentials: 'Неверная почта или пароль.',
    emailAlreadyTaken: 'Аккаунт с этой почтой уже есть.',
    tooManyAttempts: 'Слишком много попыток. Подождите {{minutes}} мин.',
    newDeviceNotFound: 'Это уведомление устарело. Обновите страницу.',
  },
  machines: {
    machineNotFound: 'Эта машина уже отвязана.',
    machineOffline: 'Эта машина не в сети.',
  },
  agents: {
    agentNotFound: 'Этого агента уже удалили.',
    nameRequired: 'Введите имя.',
    nameTooLong: 'Не длиннее {{agents.nameMaxLength}} символов.',
    nameInvalid: 'Только буквы и цифры, между ними можно «-» и «_».',
    nameTaken: 'Агент с таким именем уже есть.',
    descriptionRequired: 'Опишите, кто этот агент и для чего он.',
    descriptionTooLong: 'Не длиннее {{agents.descriptionMaxLength}} символов.',
    instructionsTooLong:
      'Не длиннее {{agents.instructionsMaxLength}} символов.',
    folderInvalid: 'Введите полный путь к папке.',
    tooManyFolders: 'Не больше {{agents.foldersMaxCount}} папок.',
    runtimeRequired: 'Выберите runtime.',
    runtimeNotFound: 'Этот runtime больше не доступен. Выберите другой.',
    avatarImageNotFound: 'Это изображение уже заменили. Выберите другое.',
    avatarImageInvalid: 'Не удалось прочитать изображение. Выберите другое.',
  },
} satisfies typeof en;
