# Murr

Выполните `pnpm install` в корне репозитория.

| Команда                              | Действие                                                        |
| ------------------------------------ | --------------------------------------------------------------- |
| `pnpm dev` или `pnpm nx dev desktop` | Web и Electron с общим Vite-сервером на `http://localhost:5173` |
| `pnpm nx dev web`                    | Только Web                                                      |
| `pnpm lint`                          | Oxlint и Steiger                                                |
| `pnpm typecheck`                     | Проверка типов                                                  |
| `pnpm build`                         | Сборка обоих приложений                                         |
| `pnpm nx build web`                  | Сборка Web в `apps/web/build`                                   |
| `pnpm nx preview web`                | Просмотр сборки Web                                             |
| `pnpm nx build desktop`              | Упаковка Desktop для текущей ОС без установщика                 |
| `pnpm nx make desktop`               | Windows — NSIS, Linux — AppImage и DEB, macOS — DMG и ZIP       |

Все маршруты ведут на `/login`. Кнопка входа активна при корректной почте и непустом пароле. Авторизация пока не подключена, данные формы не отправляются. Для прямых переходов настройте сервер на выдачу `index.html` по клиентским маршрутам.

Desktop сохраняет сборки в `apps/desktop/build`. При первом запуске в режиме разработки скачивается Electron.

## Аналитика Web и Desktop

Web на `https://app.murr.run` и упакованный Electron на `app://murr/` отправляют события в один проект Umami. В данных событий передаются `platform` (`web` или `desktop`) и `version` из пакета приложения. ОС определяет Umami по User-Agent. В режиме разработки аналитика отключена. Публичный ID сайта указан в [модуле аналитики](apps/web/src/shared/lib/analytics.ts).

В [Umami](https://analytics.kalkutin.dev/websites/bdd0dbdc-e761-4799-957a-15a34dd3bd0a) воронка начинается с просмотра `/login`. Событие `login_started` отмечает первое изменение любого поля за показ формы, `login_submitted` — каждую отправку после валидации формы. Успешный вход пока не измеряем. Содержимое полей, параметры URL и адрес предыдущей страницы не передаются.

## Windows x64 из WSL

Для `pnpm make:win` нужен доступ к Windows PowerShell из WSL. Результат — неподписанный установщик `apps/desktop/build/Murr-Setup-<версия>-x64.exe` с выбором папки установки.

[Скрипт](apps/desktop/scripts/make-windows.sh) собирает временную копию исходников, включая новые файлы, не игнорируемые Git. В `%TEMP%\MurrBuild` остаются Node.js, pnpm и кеши. При изменении lock-файла кеши зависимостей сбрасываются. Между сборками каталог можно удалить, для восстановления нужен интернет.

## Сборки в GitHub Actions

Только слияние PR в `master` запускает [Release](.github/workflows/release.yml) и [сборку Desktop](.github/workflows/release-desktop.yml). В Artifacts доступны `Murr-Windows-{x64,arm64}` и `Murr-Linux-{x64,arm64}`. GitHub Release пока не публикуется.

[Архитектура](docs/architecture.md) · [Компоненты и тема](libs/ui/README.md)
