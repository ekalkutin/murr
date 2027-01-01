# Murr

| Команда                       | Действие                                        |
| ----------------------------- | ----------------------------------------------- |
| `pnpm dev`                    | Web на `http://localhost:5173`, Electron и API  |
| `pnpm nx dev @murr/web`       | Только Web                                      |
| `pnpm nx dev @murr/server`    | Только API на `http://localhost:3000/api`       |
| `pnpm test`                   | Тесты, нужен запущенный Docker                  |
| `pnpm nx build @murr/desktop` | Desktop без установщика                         |
| `pnpm nx make @murr/desktop`  | Установщики для текущей ОС                      |
| `pnpm make:win`               | Установщик Windows x64 из WSL, нужен PowerShell |

Сборки Desktop лежат в `apps/desktop/build`. Кеш `make:win` хранится в `%TEMP%\MurrBuild`, его можно удалить.

## Daemon

```sh
pnpm nx build @murr/daemon
pnpm --filter @murr/daemon daemon pair ABCD-1234 --server http://localhost:3000
pnpm --filter @murr/daemon daemon start
```

`service install` вместо `start` включает автозапуск в Linux, `service uninstall` отключает. Журнал: `journalctl --user -u murr -f`.

Команду `pair` с готовым кодом показывает страница «Машины», кнопка «Добавить машину».

## Сервер

Перед первым запуском скопируйте `.env.example` в `.env` и заполните `JWT_SECRET`.

База: `docker compose up -d postgres`, затем `pnpm db:migrate` из `apps/server`. Весь стек с миграциями: `docker compose up -d --build`.

Схемы лежат в `infrastructure/persistence/schema` каждого [модуля](apps/server/src/modules). После их изменения, из `apps/server`:

```sh
pnpm db:generate && pnpm prisma migration plan --name <имя> && pnpm db:migrate
```

Коммитьте всю папку `migrations`: от `refs/db.json` строится следующая миграция. Без миграции на изменённую схему `pnpm test` упадёт.

## Релизы

Мерж в `master` [выпускает релиз](.github/workflows/release.yml), если в нём есть `feat`, `fix`, `perf` или несовместимые изменения. Установленные Windows и AppImage обновятся сами, deb нужно обновлять вручную.

- Версию выбирает semantic-release. Не ставьте теги `v*` вручную и не меняйте `0.0.0` в `package.json`.
- Если сборка упала, перезапустите workflow: он продолжит тот же релиз.

## Аналитика

Web на `https://app.murr.run` и собранный Desktop отправляют события в [Umami](https://analytics.kalkutin.dev/websites/bdd0dbdc-e761-4799-957a-15a34dd3bd0a). Стройте воронку от `sign_in_form_shown`, а не от просмотра `/sign-in`: при первом запуске там сначала открывается выбор языка.

- `sign_in_started` — первый ручной ввод. Автозаполнение не учитывается.
- `sign_in_submitted` — отправка заполненной формы, а не успешный вход.

Содержимое полей и параметры URL не передаются. При включённом Do Not Track события не отправляются.

[Архитектура](docs/architecture.md) · [Компоненты и тема](libs/ui/README.md)
