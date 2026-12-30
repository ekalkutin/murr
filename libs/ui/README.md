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
