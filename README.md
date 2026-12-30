# murr

## Веб-приложение

Из корня репозитория выполните `pnpm install`. Команда `pnpm dev` запускает Web и Desktop вместе. Для запуска только Web используйте `pnpm nx dev web`. Vite выведет адрес в терминале. Страница входа доступна по пути `/login`. Пока это единственный экран, остальные пути перенаправляют на него.

Форма работает в деморежиме. Браузер проверяет поля, а приложение показывает анимацию без отправки данных и создания сессии.

- `pnpm lint` запускает Oxlint и Steiger.
- `pnpm typecheck` проверяет типы.
- `pnpm nx build web` собирает приложение в `apps/web/build`.
- `pnpm nx preview web` запускает локальный просмотр сборки.

Для прямого перехода на `/login` настройте сервер на выдачу `index.html` для клиентских маршрутов.

## Desktop

После `pnpm install` запустите `pnpm nx dev desktop` из корня. Nx запускает Web на `http://localhost:5173`, затем electron-vite собирает main и preload и открывает окно Murr. При первом запуске Electron скачивает бинарный файл для вашей ОС. Web и Desktop используют один сервер с HMR.

- `pnpm nx build desktop` собирает Web и упаковывает приложение для текущей ОС без установщика.
- `pnpm nx make desktop` создаёт установщик NSIS для Windows x64 или ARM64, AppImage и DEB для Linux или DMG и ZIP для macOS.
- `pnpm build` собирает оба приложения.

Готовые файлы находятся в `apps/desktop/build`. В `apps/desktop/out` лежат промежуточные файлы main и preload. Упакованное приложение открывает интерфейс из ASAR без локального веб-сервера.

Интерфейс Electron собирает проект `web`. В конфигурации electron-vite обязательны только `main` и `preload`, их наличие проверяет TypeScript. Флаг `--ignoreConfigWarning` отключает проверку полноты секций electron-vite, которая ожидает ещё и `renderer`.

### Windows из WSL

В Windows x64 с доступным из WSL PowerShell запустите из корня репозитория `pnpm make:win`. Установщик появится в `apps/desktop/build/Murr-Setup-<версия>-x64.exe`. Он позволяет выбрать папку установки. Цифровая подпись не настроена.

Скрипт скачивает указанные в нём версии Node.js и pnpm для Windows и хранит их в `%TEMP%\MurrBuild\tools`. Переменные окружения меняются только для процесса сборки. Инструменты, кеши и хранилище pnpm остаются внутри `%TEMP%\MurrBuild`. При изменении lock-файла скрипт пересоздаёт кеши зависимостей.

Сборка работает с копией исходников в `workspace`, включая новые файлы, которые Git не игнорирует. Скрипт удаляет эту папку при выходе и перед следующим запуском. Между сборками можно удалить весь каталог `%TEMP%\MurrBuild`. Следующий запуск восстановит его, для этого понадобится интернет.

### Сборка после слияния PR

После слияния PR в `master` [Release](.github/workflows/release.yml) запускает [сборку Desktop](.github/workflows/release-desktop.yml) командой `pnpm nx make desktop`. Прямой push и закрытие PR без слияния сборку не запускают.

В разделе Artifacts выберите сборку для своей ОС и архитектуры.

- Windows — `Murr-Windows-x64` и `Murr-Windows-arm64` с установщиком NSIS.
- Linux — `Murr-Linux-x64` и `Murr-Linux-arm64` с AppImage и DEB.

Workflow пока не публикует GitHub Release.
