import type en from './auth-errors.en';

export default {
  identity: {
    emailRequired: 'Введите электронную почту.',
    emailTooLong: 'Не длиннее {{identity.emailMaxLength}} символов.',
    emailInvalid: 'Проверьте адрес электронной почты.',
    passwordRequired: 'Введите пароль.',
    passwordTooShort: 'Не короче {{identity.passwordMinLength}} символов.',
    passwordTooLong: 'Не длиннее {{identity.passwordMaxLength}} символов.',
  },
  api: {
    UNAUTHENTICATED: 'Войдите, чтобы продолжить.',
    INVALID_CREDENTIALS: 'Неверная почта или пароль.',
    EMAIL_ALREADY_TAKEN: 'Аккаунт с этой почтой уже есть.',
    unavailable: 'Не удалось связаться с Murr. Попробуйте ещё раз.',
    unexpected: 'Что-то пошло не так. Попробуйте ещё раз.',
  },
} satisfies typeof en;
