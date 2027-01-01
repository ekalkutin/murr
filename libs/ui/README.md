# @murr/ui

Web и Electron собирают TSX пакета напрямую. Подключите Tailwind CSS 4, добавьте `@murr/ui` через `workspace:*`, а `react` и `react-dom` через `catalog:`.

В точке входа один раз импортируйте стили и оберните приложение в `TooltipProvider`.

```tsx
import '@murr/ui/styles.css';

import { MurrLogo, NightScene } from '@murr/ui/brand';
import { ThemeToggle } from '@murr/ui/components/theme-toggle';
import { TooltipProvider } from '@murr/ui/primitives/tooltip';
```

## Тема и графика

- Класс `dark` на `<html>` включает тёмную тему. Для `ThemeToggle` используйте `ThemeProvider` из `next-themes` с `attribute="class"`, `storageKey="murr-theme"` и `defaultTheme="dark"`. Чтобы избежать вспышки при загрузке, подключите [скрипт темы](../../apps/web/public/init-theme.js) в начале `<head>` без `async` и `defer`.
- Задайте высоту `NightScene` через контейнер или `className`. Меняйте `pose` без перемонтирования, чтобы сохранить анимацию. Доступны `idle` (по умолчанию), `password` и `work`.
- Логотип и иконки доступны через `@murr/ui/brand/logo/*` и `@murr/ui/brand/icons/*`. [Vite](../../apps/web/vite.config.ts) размещает иконки в корне сайта и сборки.

## shadcn

Не редактируйте `src/shadcn/` вручную. Обёртки храните в `src/components/`, токены темы — в `src/styles/tokens.css`. Вид сообщений, меню, диалогов, полей и списков правят `alerts.css`, `popups.css`, `dialogs.css`, `fields.css` и `items.css` из той же папки. Алиас `@murr/ui/blocks` из [components.json](./components.json) доступен только CLI и внутри пакета.

Обновление кнопки из корня репозитория

```sh
pnpm --filter @murr/ui shadcn add button --overwrite
```
