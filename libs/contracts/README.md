# @murr/contracts

Zod-схемы, типы и константы API. Контракт лежит у приложения, которое отвечает на запросы, модули называются как в его `src/modules`: `server/identity`.

- Импортируйте модуль целиком: `@murr/contracts/server/identity`. Менять `exports` для нового модуля не нужно.
- Тип DTO выводите из схемы: `accountSchema` → `AccountDto`.
- В схемах только ключи ошибок, тексты хранит Web в [shared/errors](../../apps/web/src/shared/errors).
- Общие для модулей формат ошибки и адрес сервера лежат в `server/errors` и `server/address`.
- Node.js запускает файлы без сборки: пишите относительные импорты с `.ts`, не используйте `enum` и `namespace`.
