import { PlushBot, type PlushBotProps } from '@norbert_bodziony/bloub/plush';
import { render } from '@solidjs/web';
import {
  createComponent,
  createStore,
  flush,
  getOwner,
  OBSERVE,
} from 'solid-js';

/**
 * The plush is a Solid component. It lives in an element of its own, and React
 * only passes new properties to it.
 */
export const mountPlushBot = (host: HTMLElement, initial: PlushBotProps) => {
  const [props, setProps] = createStore<PlushBotProps>({ ...initial });
  const unmount = render(() => {
    // The library reads its signals untracked, Solid warns about every read.
    const owner = getOwner();
    if (owner) OBSERVE?.exclude(owner);
    return createComponent(PlushBot, props);
  }, host);

  return {
    update: (next: PlushBotProps) => {
      setProps((draft) => {
        Object.assign(draft, next);
      });
      flush();
    },
    unmount,
  };
};
