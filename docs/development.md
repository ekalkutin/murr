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

`http://localhost:5173/chats` соединяется с привязанными машинами. В режиме разработки меню с колбой справа вверху включает любое состояние на выдуманных данных: запрос разрешения, нет прямого пути, ошибку и другие.

### Чаты с телефона

Ключ устройства браузер создаёт только на `https://` и `localhost`, поэтому по адресу компьютера в Wi-Fi чаты не откроются. С Android хватает кабеля, в интернет ничего не выставляем:

1. Запустите `pnpm nx dev @murr/web` и привяжите машину из репозитория со своими `MURR_HOME` и `XDG_DATA_HOME`, чтобы не задеть рабочую.
2. Включите на телефоне отладку по USB, подключите кабель и откройте в Chrome на компьютере `chrome://inspect/#devices`.
3. В [Port forwarding](https://developer.chrome.com/docs/devtools/remote-debugging/local-server) укажите порт `5173` и адрес `localhost:5173`.
4. Откройте на телефоне `http://localhost:5173/chats`.

По кабелю идут страница и обмен адресами, а сами чаты — по сети телефона. Поэтому без Wi-Fi и VPN так проверяется настоящий мобильный интернет. Для iPhone нужен адрес с настоящим сертификатом.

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

Перед тем как скопировать `~/.murr` или вернуть его из копии, остановите Murr: `systemctl --user stop murr`. Копия поверх работающего Murr испортит базу чатов.

### Чаты без Web

С чатами работающего daemon можно говорить и через файл сокета. Каждая строка — команда или событие из [@murr/contracts/daemon/chats](../libs/contracts/src/daemon/chats) в JSON:

```sh
MURR_CHATS_SOCKET=/tmp/murr.sock pnpm --filter @murr/daemon daemon start
nc -U /tmp/murr.sock
{"id":"0b0e7c5e-93a5-4f0e-9a55-3f0d1c0f7a11","command":"subscribe","data":{"protocolVersion":1,"cursor":null}}
```

Путь должен быть короче 108 символов. Сокет открывает только эта переменная, доступ к нему есть только у вашего пользователя.

Чтобы проверка не задела ваши данные, задайте свои `MURR_HOME`, `XDG_DATA_HOME` и `HOME`: личные папки агентов лежат в `~/Murr`.

### Прямая связь

Daemon берёт свободный UDP-порт. Чтобы занять один и открыть его в firewall сервера: `murr udp-port 41000`, вернуть как было — `murr udp-port any`. Перезапуск не нужен. Свои STUN-серверы задаёт `MURR_STUN_SERVERS=host:port,host:port`: имена ищем в DNS, `/etc/hosts` не читаем.

Проверка в настоящих сетях — два NAT, VPN, закрытый UDP, потери пакетов, `kill -9` — работает в своих пространствах имён и сеть компьютера не трогает. Нужны Docker, `nft` и Chromium от Playwright:

```sh
pnpm nx run-many -t build -p @murr/server @murr/daemon
pnpm --filter @murr/link check --only 'NAT|потери'
```

Если `nft` установлен не в `PATH`, путь к нему задаёт `NFT`.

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

На сервере всегда указывайте `-f docker-compose.yml`: иначе Compose подхватит и `docker-compose.override.yml`, если он там есть. На своём компьютере, наоборот, не указывайте: как собирать образы, написано только в `docker-compose.override.yml`.

Образы собирают и отправляют из репозитория на своём компьютере. Нужен файл `.env`: без него Compose не начнёт сборку. Сначала выполните `docker login` и `pnpm typecheck`: сборка проходит и с ошибками типов. Перед первым таким релизом сохраните там же нынешние образы как 1.3.0: сейчас у них есть только тег `latest`, и новый его перезапишет.

```sh
for image in server web; do
  docker pull ekalkutin/murr-$image:latest
  docker tag ekalkutin/murr-$image:latest ekalkutin/murr-$image:1.3.0
  docker push ekalkutin/murr-$image:1.3.0
done
```

1. На сервере сделайте копию базы:

   ```sh
   docker compose -f docker-compose.yml exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_USER"' > murr.dump
   ```

2. На своём компьютере соберите образы с номером будущей версии и отправьте их и под ним, и как `latest`. С `feat` вырастет второе число, только с `fix` и `perf` — третье. Без своего тега у версии откатиться будет не на что, а без `latest` сервер, где `MURR_TAG` не задан, останется на прежней.

   ```sh
   export MURR_TAG=1.4.0 VITE_APP_VERSION=1.4.0
   docker compose build server web
   docker compose push server web
   for image in server web; do
     docker tag ekalkutin/murr-$image:$MURR_TAG ekalkutin/murr-$image:latest
     docker push ekalkutin/murr-$image:latest
   done
   unset MURR_TAG VITE_APP_VERSION
   ```

3. Замените на сервере `docker-compose.yml` на нынешний: прежний не читает `MURR_TAG`. Запишите `MURR_TAG=1.4.0` в `.env` и обновите сервер вместе с миграцией, потом Web:

   ```sh
   docker compose -f docker-compose.yml pull server web
   docker compose -f docker-compose.yml up -d server
   docker compose -f docker-compose.yml up -d web
   ```

   Если сервер уже знает `TRUSTED_PROXIES`, запишите в `.env` подсеть Docker и адрес своего reverse proxy, например `TRUSTED_PROXIES=172.18.0.0/16, 100.64.0.5`, и повторите `up -d server`. Без подсети не обойтись: к серверу обращается контейнер `web`. Шире не указывайте: клиент из доверенного диапазона подделает `X-Forwarded-For` и обойдёт предел на подбор пароля. Адрес proxy стоит первым в строках журнала `web`, а подсеть покажет команда:

   ```sh
   docker network inspect -f '{{(index .IPAM.Config 0).Subnet}}' $(docker inspect -f '{{range .NetworkSettings.Networks}}{{.NetworkID}} {{end}}' $(docker compose -f docker-compose.yml ps -q web))
   ```

4. Сразу после этого смержите в `master`. Если версия протокола машин сменилась, прежние daemon не в сети, пока релиз не выйдет.

### Откат сервера

Откатывайте только до мержа в `master`. После релиза daemon уже новый, сам назад не вернётся и со старым сервером не работает: выпускайте исправление.

На сервере верните прежнюю версию в `MURR_TAG` в файле `.env` и запустите сервер без миграций. Прежний образ не знает новых миграций, и контейнер `migrate` упал бы, а без него `server` не стартует.

```sh
unset MURR_TAG # иначе значение из терминала важнее, чем в .env
docker compose -f docker-compose.yml up -d --no-deps server web
```

Базу при этом не откатывайте: прежний сервер с новой схемой работает. Но сервер до 1.4.0 о законченных входах не знает: пока он запущен, «Выйти на всех устройствах» не действует, и отключённые устройства снова в аккаунте.

### Восстановление базы из копии

Всё, что появилось после копии, пропадёт. Сначала сохраните нынешнюю базу в другой файл, как в первом шаге релиза. Если начинаете заново после сбоя, сохранять её ещё раз не нужно: вы перезапишете хорошую копию.

Отдельно сохраните то, что копия отменила бы: каких агентов удалили, какие входы закончили и какие устройства отозвали. Иначе машина, которая об удалении ещё не знает, вернёт агента, а украденный телефон снова окажется в аккаунте.

Если нынешняя база не читается, вместо первых двух команд с `deleted.sql` закончите все входы, войти заново придётся всем:

```sh
echo 'update identity.account set "sessionsValidFrom" = now(); update links.device set "revokedAt" = now() where "revokedAt" is null;' > deleted.sql
```

```sh
docker compose -f docker-compose.yml stop server
docker compose -f docker-compose.yml exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" --data-only --column-inserts --on-conflict-do-nothing -t agents.deleted_agent -t identity.session -t links.device "$POSTGRES_USER"' >> deleted.sql
docker compose -f docker-compose.yml exec -T postgres sh -c 'psql -At -U "$POSTGRES_USER" "$POSTGRES_USER"' >> deleted.sql <<'SQL'
select format('update identity.account set "sessionsValidFrom" = greatest("sessionsValidFrom", %L) where id = %L;', "sessionsValidFrom", id) from identity.account where "sessionsValidFrom" is not null;
select format('update identity.session set "endedAt" = %L where id = %L;', "endedAt", id) from identity.session where "endedAt" is not null;
select format('update links.device set "revokedAt" = %L where id = %L;', "revokedAt", id) from links.device where "revokedAt" is not null;
SQL
docker compose -f docker-compose.yml exec -T postgres sh -c 'dropdb --force -U "$POSTGRES_USER" --maintenance-db=postgres "$POSTGRES_USER" && createdb -U "$POSTGRES_USER" --maintenance-db=postgres "$POSTGRES_USER"'
docker compose -f docker-compose.yml exec -T postgres sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_USER" --exit-on-error' < murr.dump
docker compose -f docker-compose.yml run --rm migrate
echo 'delete from agents.agent where id in (select id from agents.deleted_agent);' >> deleted.sql
docker compose -f docker-compose.yml exec -T postgres sh -c 'psql -U "$POSTGRES_USER" "$POSTGRES_USER"' < deleted.sql
docker compose -f docker-compose.yml up -d server
```

Команды можно повторить с начала: `>>` сохраняет всё, что записали до сбоя, а ошибки «no matching tables» и «does not exist» ничего не портят. Ошибки про `ownerId_fkey`, `accountId_fkey` и `sessionId_fkey` не страшны: этих аккаунтов нет в копии. Если вы откатили сервер на прежнюю версию, пропустите `migrate` и добавьте к последней команде `--no-deps`.

Агентов, которых нет в копии, вернут машины, когда подключатся, с прежними номерами и чатами. Своя картинка и агенты без машины не вернутся.

Проверьте режим прав у агентов: вместе с копией могло вернуться разрешение работать без вопросов, которое вы уже отозвали.

Машины, которых в копии нет, сервер не узнает. Чаты на них останутся. Чтобы вернуть такую машину вместе с чатами, создайте код на странице «Машины» и выполните на ней `murr pair <код>` без `--replace`. В новой базе с новым аккаунтом это не сработает: его чаты нельзя отличить от чужих.

## Аналитика

`https://app.murr.run` и собранный Desktop отправляют события в [Umami](https://analytics.kalkutin.dev/websites/bdd0dbdc-e761-4799-957a-15a34dd3bd0a), кроме случаев с включённым Do Not Track. Содержимое полей и параметры URL не передаются.

- Воронку стройте от `sign_in_form_shown`, а не от просмотра `/sign-in`: при первом запуске там сначала открывается выбор языка.
- `sign_in_started` — первый ручной ввод, без автозаполнения.
- `sign_in_submitted` — отправка заполненной формы, а не успешный вход.
