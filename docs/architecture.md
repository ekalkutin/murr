# Архитектура Murr

## Web и Electron

[Web](../apps/web/package.json) на React и Vite отвечает за интерфейс и клиентскую логику в браузере и главном окне Electron. [Desktop](../apps/desktop/package.json) отвечает за Main, preload, IPC, окна и интеграцию с ОС. Приложения не импортируют исходники друг друга.

В разработке Electron открывает Vite с HMR. При сборке Nx запускает `@murr/web:build`, затем electron-builder помещает `apps/web/build` в ASAR. Electron открывает `app://murr/` без веб-сервера. Поэтому electron-vite собирает только `main` и `preload`, а `--ignoreConfigWarning` отключает предупреждение об отсутствии `renderer`.

Дерево маршрутов общее, роутер выбираем в точке входа.

- Web — `createBrowserRouter`. При прямом переходе сервер отдаёт `index.html`, отдельно обрабатывая API и статику.
- Electron — `createMemoryRouter`. Для восстановления сессии планируем передавать сохранённый путь в `initialEntries`. Внешние ссылки `murr://` будет проверять Main перед передачей пути в окно.

## Сервер

[Server](../apps/server/package.json) — NestJS, Prisma 8 и PostgreSQL. Переменные окружения проверяет Zod-схема в [env.ts](../apps/server/src/env.ts).

Модули лежат в [modules](../apps/server/src/modules) и делятся на слои. Зависимости направлены внутрь, к `domain`. Домен ничего не загружает сам: данные ему передаёт use-case.

```
<модуль>/
  domain/
    entities/             агрегаты и сущности
    value-objects/        id и другие значения, *.vo.ts
  application/
    use-cases/            по одному сценарию в файле
    ports/                интерфейсы репозиториев и внешних сервисов
    mappers/              агрегат → DTO
    exceptions/
  infrastructure/
    persistence/          schema/ и repositories/*.impl.ts
    adapters/             реализации портов, *.impl.ts
  presentation/http/      контроллеры, guards/ и сессия
```

- Папку импортируют через её `index.ts`, файлы внутри неё — напрямую. Провайдеры Nest слой собирает в своём `index.ts`.
- Value object лежит в своём модуле, общий для всех (`AccountId`) — в [shared/kernel](../apps/server/src/shared/kernel).
- Общие декораторы и фильтры HTTP лежат в [shared/http](../apps/server/src/shared/http).
- Use-case принимает и возвращает DTO из `@murr/contracts`, контроллер агрегатов не видит. Домен и репозитории о DTO не знают.
- Если один и тот же DTO собирают несколько use-case, выносим функцию в `mappers/`. Если один — собираем прямо в нём.

### Авторизация

Сессия — JWT в httpOnly-cookie `murr_session`. Сервер сессии не хранит: выход удаляет cookie, но выданный токен действует до истечения `JWT_EXPIRES_IN`. Все маршруты сервера закрывает глобальный `SessionGuard`, открытые помечаем `@Public()`. Маршруты Web закрывает вложенность в `accountRoute`, а страницы входа — в `guestRoute` из [shared/session](../apps/web/src/shared/session).

Интерфейс обращается к `/api` на своём origin, поэтому CORS не нужен. Запросы передают серверу Vite в разработке, nginx в Docker и обработчик `app://` в собранном Electron.

## Границы кода

- FSD применяем только в `apps/web/src`. Команда `pnpm lint:fsd` запускает [Steiger](../apps/web/steiger.config.ts) для проверки импортов, публичных API и структуры слайсов. Границы пакетов задаём в Oxlint.
- Тексты ошибок лежат в слайсе, который их показывает: для входа и регистрации это [pages/auth](../apps/web/src/pages/auth/i18n). Форма хранит ключ, текст выводит `useErrorText()`. Общие тексты выносим в `shared`, когда появится второй потребитель.
- [@murr/ui](../libs/ui/README.md) содержит компоненты и тему. Платформенные действия передаём через пропсы.
- В [@murr/platform](../libs/platform/package.json) функция `createPlatform()` выбирает адаптер по наличию `window.murr`. Компоненты получают его через `PlatformProvider` и `usePlatform()`. API сообщает тип окружения. В сборках с автообновлением доступен `updater`.
- [@murr/contracts](../libs/contracts/README.md) содержит Zod-схемы и типы сетевых API, разложенные по приложениям и модулям.
- `@murr/platform` не импортирует Electron. IPC, проверка данных и обработчики остаются в Desktop. Через `contextBridge` каждое окно получает только нужные операции.

### Запросы к API

Серверные данные кеширует TanStack Query. Образцы: [accountQuery](../apps/web/src/shared/session/account-query.ts) для чтения, [useSignIn](../apps/web/src/pages/auth/api/use-sign-in.ts) для изменения.

- Ключ запроса начинается с модуля сервера: `['identity', 'me']`.
- Данные, без которых страница не открывается, загружает loader маршрута через `queryClient.fetchQuery()`.

## Планы

Добавляем пакеты по мере появления потребителей.

- **Сеть.** `apps/server` отвечает за API и события, `apps/daemon` — за локальные задачи и события агентов. Схемы и типы WebSocket добавим в `@murr/contracts`.
- **Платформа.** Для буфера обмена, уведомлений и внешних ссылок используем общий интерфейс. Настройки `island` показываем только при наличии этой возможности, как сейчас `updater`.
- **Dynamic Island.** После появления событий агентов добавим окно со своим preload и React-интерфейсом в `apps/desktop/src/renderer/island`. Main передаёт окну состояние агентов и принимает команды. Настройки остаются в основном окне. Проверим, что островок работает при закрытом основном окне, пока приложение в трее.

### Логирование и телеметрия

Каждое приложение настраивает оба сервиса при запуске независимо от React.

`@murr/logger` пишет в консоль браузера для Web, в консоль или через IPC в Main для Electron Renderer, в консоль и файлы для Main и daemon. Сервер пишет JSON в stdout. Файловый адаптер подключаем через `@murr/logger/node`, чтобы Node.js не попадал в браузерную сборку.

В `@murr/telemetry` задаём разрешённые поля для каждого события и централизованно фильтруем данные. Исключаем чаты, промпты, исходный код, секреты и локальные пути. При отключённой телеметрии ничего не отправляем.

## Технический долг

- [ ] Определить порядок подписи сборок Windows. Сейчас установщики не подписаны, подлинность обновлений подтверждают только HTTPS и SHA-512 из манифеста.
- [ ] Выбрать способ обновления deb: APT-репозиторий или установка с запросом системных прав.
