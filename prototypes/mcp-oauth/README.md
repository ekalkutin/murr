# Прототип: вход в MCP-серверы (OAuth)

Проверяет самое рискованное, в приложение не входит. Код написан заново, из openbot ничего не скопировано.

```sh
cd prototypes/mcp-oauth && npm install
npm run sign-in            # вход из браузера, вставка адреса, обновление, выход
npm run agents             # Claude Code и Codex: вызов, истечение токена, отзыв
node check-agents.mjs --writes  # то же с инструментом без пометки «только чтение»
node nginx/check.mjs       # что остаётся в журнале nginx, нужен Docker
```

- `daemon.mjs` — вход, файл с токенами и локальный прокси, который подставляет токен.
- `mcp-server.mjs` — чужой MCP-сервер с OAuth: короткие токены, одноразовый refresh.
- `web-server.mjs`, `page.html` — сервер murr с журналом и страница. Прямой канал заменён запросом к daemon.
- `agent.mjs`, `fake-api.mjs` — настоящие CLI через ACP-адаптеры murr, отдельный `HOME`, поддельный API. Адаптеры берутся из `~/.local/share/murr/adapters`.
