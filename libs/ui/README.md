# @murr/ui

Общие React-компоненты для веб-приложения и renderer-процесса Electron. Приложение собирает TSX напрямую.

## Подключение

Добавьте `"@murr/ui": "workspace:*"` в зависимости приложения. Для `react` и `react-dom` укажите `"catalog:"` и выполните `pnpm install`. Подключите Tailwind CSS 4 в сборщике приложения и импортируйте стили один раз в точке входа.

```tsx
import '@murr/ui/styles.css';

import { LoadingButton } from '@murr/ui/components/loading-button';
import { TooltipProvider } from '@murr/ui/primitives/tooltip';

type Props = {
  saving: boolean;
};

export const Example = (props: Props) => {
  const { saving } = props;

  return (
    <TooltipProvider>
      <LoadingButton loading={saving}>Сохранить</LoadingButton>
    </TooltipProvider>
  );
};
```

В приложении разместите `TooltipProvider` в корне дерева. Для тёмной темы добавьте класс `dark` к `<html>`.

## Фирменный стиль

`@murr/ui/styles.css` подключает Inter, палитру Murr и цвета светлой и тёмной тем. Для `ThemeToggle` оберните приложение в `ThemeProvider` из `next-themes` с `attribute="class"`. Подключите [скрипт инициализации темы](../../apps/web/public/init-theme.js) в начале `<head>` без `async` и `defer`, чтобы применить сохранённую тему до первой отрисовки. Используйте ключ `murr-theme` и тёмную тему по умолчанию.

```tsx
import * as React from 'react';

import { MurrLogo, NightScene } from '@murr/ui/brand';
import { ThemeToggle } from '@murr/ui/components/theme-toggle';

export const BrandExample = () => {
  return (
    <React.Fragment>
      <MurrLogo width={108} />
      <ThemeToggle />
      <NightScene className='aspect-[11/12] rounded-2xl' pose='idle' />
    </React.Fragment>
  );
};
```

Укажите высоту сцены через контейнер или `className`. Свойство `pose` принимает `idle` (по умолчанию), `password`, `work` и `done`. При смене состояния сохраняйте компонент в дереве React, чтобы анимации продолжались.

Исходники логотипа доступны через `@murr/ui/brand/logo/*`, иконки приложения через `@murr/ui/brand/icons/*`. [Vite](../../apps/web/vite.config.ts) раздаёт иконки из корня сайта в разработке и копирует их в корень сборки. Web и Electron используют одинаковые пути, например `/favicon.ico` и `/app-180.png`.

## Код Murr

- `src/components` — общие компоненты на основе примитивов shadcn.
- `src/hooks` и `src/lib` — хуки и утилиты Murr.
- `src/styles/tokens.css` — переопределения темы в `:root` и `.dark`.

## Обновление shadcn

Файлы в `src/shadcn` не редактируйте вручную. CLI может их перезаписать. Алиасы в [components.json](./components.json) направляют примитивы в `src/shadcn/primitives`, а готовые блоки — в `src/shadcn/blocks`. Алиас `@murr/ui/blocks` доступен только CLI и внутри пакета.

Чтобы обновить кнопку, выполните из корня репозитория

```sh
pnpm --filter @murr/ui shadcn add button --overwrite
```
