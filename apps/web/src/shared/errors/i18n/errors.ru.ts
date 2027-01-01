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
    invalidCredentials: 'Неверная почта или пароль.',
    emailAlreadyTaken: 'Аккаунт с этой почтой уже есть.',
  },
  machines: {
    pairingCodeInvalid: 'Код неверный, истёк или уже использован.',
    machineKeyInvalid: 'Машина прислала неверный ключ.',
    machineNotFound: 'Эта машина уже отвязана.',
  },
} satisfies typeof en;
