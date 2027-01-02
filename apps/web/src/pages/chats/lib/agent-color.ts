import { COLOR_BY_ID } from 'bloub-react';
import type React from 'react';

import { AvatarKind, type AgentAvatarDto } from '@murr/contracts/server/agents';

/** Below it white text on the color is hard to read. */
const MIN_CONTRAST = 3;
const WHITE = '#fff';
const DARK = '#141414';
const BLACK = '#000';

/** WCAG AA for usual text. */
const READABLE_CONTRAST = 4.5;
/** The same as `--color-chat-own-pale` and `--background` in `@murr/ui`. */
const PALE_SHARE = 0.6;
const BACKGROUND = { light: '#f5f5f6', dark: '#1a1a1a' };

type Rgb = [red: number, green: number, blue: number];

const rgb = (hex: string): Rgb => {
  const full = hex.length === 4 ? hex.replace(/[^#]/g, '$&$&') : hex;
  const channel = (start: number) =>
    Number.parseInt(full.slice(start, start + 2), 16);
  return [channel(1), channel(3), channel(5)];
};

const linear = (channel: number): number => {
  const share = channel / 255;
  return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
};

const luminance = ([red, green, blue]: Rgb): number =>
  0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);

const contrast = (a: Rgb, b: Rgb): number => {
  const [dark = 0, light = 0] = [luminance(a), luminance(b)].toSorted(
    (x, y) => x - y,
  );
  return (light + 0.05) / (dark + 0.05);
};

export const textColorOn = (hex: string): string =>
  contrast(rgb(WHITE), rgb(hex)) < MIN_CONTRAST ? DARK : WHITE;

const paleColor = (hex: string, background: string): Rgb => {
  const under = rgb(background);
  const mix = (channel: number, index: number) =>
    channel * PALE_SHARE + under[index]! * (1 - PALE_SHARE);
  const [red, green, blue] = rgb(hex);
  return [mix(red, 0), mix(green, 1), mix(blue, 2)];
};

/** For the color of a message that the agent has not got. */
export const textColorOnPale = (
  hex: string,
  theme: keyof typeof BACKGROUND,
): { color: string; contrast: number } => {
  const pale = paleColor(hex, BACKGROUND[theme]);
  // On any color either white or black is readable.
  const color =
    [WHITE, DARK].find(
      (text) => contrast(rgb(text), pale) >= READABLE_CONTRAST,
    ) ?? BLACK;
  return { color, contrast: contrast(rgb(color), pale) };
};

/** Variables for `chat.css` in `@murr/ui`. An agent with a picture has no color of its own. */
export const agentColorStyle = (
  avatar: AgentAvatarDto,
): React.CSSProperties => {
  const hex =
    avatar.kind === AvatarKind.Generated
      ? COLOR_BY_ID.get(avatar.color)?.hex
      : undefined;
  return hex
    ? ({
        '--agent-color': hex,
        '--agent-color-foreground': textColorOn(hex),
        '--agent-color-pale-foreground-light': textColorOnPale(hex, 'light')
          .color,
        '--agent-color-pale-foreground-dark': textColorOnPale(hex, 'dark')
          .color,
      } as React.CSSProperties)
    : {};
};
