# @murr/contracts

Zod-схемы, типы и константы API, общие для приложений.

```
src/<приложение>/<модуль>/    server/identity
  index.ts        публичный API модуля
  api.ts          адреса методов
  dto/            запросы и ответы
  schemas/        поля, из которых собраны DTO
  validation.ts   ограничения полей и ключи текстов проверок
  errors.ts       коды ошибок
  events.ts       события WebSocket
```

- Контракт лежит у приложения, которое отвечает на запросы. Модули называются как в его `src/modules`.
- Импортируйте модуль целиком: `@murr/contracts/server/identity`. Менять `exports` для нового модуля не нужно.
- Тип DTO выводите из схемы: `accountSchema` → `AccountDto`.
- В схемах только ключи ошибок. Тексты хранит Web в [shared/errors](../../apps/web/src/shared/errors).
- Формат ответа с ошибкой, общий для всех модулей, лежит в `@murr/contracts/server/errors`.
- Префикс API и адрес сервера по умолчанию лежат в `@murr/contracts/server/address`.
- Node.js запускает файлы без сборки: пишите относительные импорты с `.ts`, не используйте `enum` и `namespace`.
