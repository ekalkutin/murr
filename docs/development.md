# Разработка Murr

[Архитектура](architecture.md) · [Словарь](glossary.md) · [Контракты](../libs/contracts/README.md) · [Компоненты и тема](../libs/ui/README.md)

## Запуск

Скопируйте `.env.example` в `.env` и заполните `JWT_SECRET`.

```sh
docker compose up -d postgres
pnpm --filter @murr/server db:migrate
pnpm dev
```

| Команда                        | Действие                                        |
| ------------------------------ | ----------------------------------------------- |
| `pnpm dev`                     | Web на `http://localhost:5173`, Electron и API  |
| `pnpm nx dev @murr/web`        | Web и API без Electron                          |
| `pnpm test`                    | Тесты, нужен запущенный Docker                  |
| `pnpm nx build @murr/desktop`  | Desktop без установщика                         |
| `pnpm nx make @murr/desktop`   | Установщики для текущей ОС                      |
| `pnpm make:win`                | Установщик Windows x64 из WSL, нужен PowerShell |
| `docker compose up -d --build` | Весь стек с миграциями                          |

Сборки Desktop лежат в `apps/desktop/build`. Кеш `make:win` в `%TEMP%\MurrBuild` можно удалить.

## Экран чатов

Пока он работает на выдуманных данных, поэтому открывается только в режиме разработки: `http://localhost:5173/chats`. Меню с колбой справа вверху включает любое состояние: запрос разрешения, обрыв связи, ошибку и другие.

## Daemon

Команду установки с готовым кодом показывает страница «Машины». Она работает в Ubuntu и WSL с systemd, x64 и arm64. Служба обновляет daemon сама. Чтобы обновить его сразу, выполните `murr update`.

Чтобы удалить, отвяжите машину на странице «Машины» и выполните:

```sh
murr service uninstall
rm -rf ~/.local/share/murr ~/.local/bin/murr ~/.murr
```

Запуск из репозитория:

```sh
pnpm nx build @murr/daemon
pnpm --filter @murr/daemon daemon pair ABCD-1234 --server http://localhost:3000
pnpm --filter @murr/daemon daemon start
```

Поговорить с runtime в текущей папке, без чатов, сервера и привязки: `node apps/daemon/build/murr.js chat claude-code` или `chat codex`. Сессию продолжает `--resume <id>`.

В Linux `service install` вместо `start` включает автозапуск, `service uninstall` отключает. Журнал: `journalctl --user -u murr -f`, у автообновления — `journalctl --user -u murr-update`.

### Чаты без Web

Пока Web к ним не подключён, с чатами работающего daemon можно говорить через файл сокета. Каждая строка — команда или событие из [@murr/contracts/daemon/chats](../libs/contracts/src/daemon/chats) в JSON:

```sh
MURR_CHATS_SOCKET=/tmp/murr.sock pnpm --filter @murr/daemon daemon start
nc -U /tmp/murr.sock
{"id":"0b0e7c5e-93a5-4f0e-9a55-3f0d1c0f7a11","command":"subscribe","data":{"protocolVersion":1,"cursor":null}}
```

Путь должен быть короче 108 символов. Сокет открывает только эта переменная, доступ к нему есть только у вашего пользователя.

Чтобы проверка не задела ваши данные, задайте свои `MURR_HOME`, `XDG_DATA_HOME` и `HOME`: личные папки агентов лежат в `~/Murr`.

### Обновление ACP-адаптеров

```sh
pnpm --filter @murr/daemon adapters:update
```

Команда записывает в [adapters.json](../apps/daemon/src/modules/runtime/infrastructure/acp/adapters.json) последние версии из npm, контрольные суммы и минимальные версии CLI. Если набор пакетов изменился так, что она не может его собрать, файл остаётся прежним.

1. Посмотрите diff. Если изменилась версия `@agentclientprotocol/sdk`, обновите её и в `package.json` daemon.
2. Соберите daemon и проверьте `chat claude-code` и `chat codex`.
3. Выпустите релиз. Daemon у пользователей обновится сам и скачает новый адаптер при следующем запуске агента.

## Схема базы

Схемы лежат в `infrastructure/persistence/schema` каждого [модуля](../apps/server/src/modules). После изменения, из `apps/server`:

```sh
pnpm db:generate && pnpm prisma migration plan --name <имя> && pnpm db:migrate
```

Коммитьте всю папку `migrations`: от `refs/db.json` строится следующая миграция.

## Релизы

Мерж в `master` [выпускает релиз](../.github/workflows/release.yml), если в нём есть `feat`, `fix`, `perf` или несовместимые изменения. Windows и AppImage обновятся сами, deb нужно обновлять вручную.

- Версию выбирает semantic-release: не ставьте теги `v*` и не меняйте `0.0.0` в `package.json`.
- Если сборка упала, перезапустите workflow: он продолжит тот же релиз.

Релиз публикует только daemon и Desktop. Образы сервера и Web собирают и выкладывают вручную, **до** мержа в `master`: новый daemon и новый Desktop со старым сервером не работают.

1. Сделайте копию базы:

   ```sh
   docker compose exec postgres sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_USER"' > murr.dump
   ```

2. Соберите образы с номером будущей версии и отправьте их. С `feat` вырастет второе число, только с `fix` и `perf` — третье. Без своего тега у версии откатиться будет не на что.

   ```sh
   MURR_TAG=1.4.0 VITE_APP_VERSION=1.4.0 docker compose build server web
   MURR_TAG=1.4.0 docker compose push server web
   ```

3. На сервере запишите `MURR_TAG=1.4.0` в `.env` и обновите сервер вместе с миграцией, потом Web:

   ```sh
   docker compose pull server web
   docker compose up -d server
   docker compose up -d web
   ```

4. Сразу после этого смержите в `master`. Если версия протокола машин сменилась, прежние daemon не в сети, пока релиз не выйдет.

### Откат сервера

Верните прежнюю версию в `MURR_TAG` и запустите сервер без миграций. Прежний образ не знает новых миграций, и контейнер `migrate` упал бы, а без него `server` не стартует.

```sh
docker compose up -d --no-deps server web
```

Базу при этом не откатывайте: прежний сервер с новой схемой работает. Если всё-таки восстановили её из копии, машины, которых в копии нет, сервер не узнает. Чаты на них останутся. Чтобы вернуть такую машину вместе с чатами, создайте код на странице «Машины» и выполните на ней `murr pair <код>` без `--replace`. В новой базе с новым аккаунтом это не сработает: его чаты нельзя отличить от чужих.

## Аналитика

`https://app.murr.run` и собранный Desktop отправляют события в [Umami](https://analytics.kalkutin.dev/websites/bdd0dbdc-e761-4799-957a-15a34dd3bd0a), кроме случаев с включённым Do Not Track. Содержимое полей и параметры URL не передаются.

- Воронку стройте от `sign_in_form_shown`, а не от просмотра `/sign-in`: при первом запуске там сначала открывается выбор языка.
- `sign_in_started` — первый ручной ввод, без автозаполнения.
- `sign_in_submitted` — отправка заполненной формы, а не успешный вход.
