# @murr/link

Прямая связь устройства с машиной. Как она устроена и почему, описано в [docs/direct-connection.md](../../docs/direct-connection.md).

- `@murr/link` — общее для браузера и daemon: `MessageStream` поверх любого `PacketChannel` и взаимная проверка. Ни WebRTC, ни DOM здесь нет.
- `@murr/link/client` — браузер: `ChatsClient` сам подключается, переподключается и повторяет команды без ответа.
- Новый транспорт — это `PacketChannel` и своя привязка канала для `proveDevice()` и `admitDevice()`.
- Node.js запускает файлы без сборки: пишите относительные импорты с `.ts`, не используйте `enum` и `namespace`.
