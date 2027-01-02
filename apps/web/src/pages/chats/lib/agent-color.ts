import { COLOR_BY_ID } from 'bloub-react';
import type React from 'react';

import { AvatarKind, type AgentAvatarDto } from '@murr/contracts/server/agents';

/** Below it white text on the color is hard to read. */
const MIN_CONTRAST = 3;
const WHITE = '#fff';
const DARK = '#141414';

const luminance = (hex: string): number => {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};

export const textColorOn = (hex: string): string =>
  1.05 / (luminance(hex) + 0.05) < MIN_CONTRAST ? DARK : WHITE;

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
      } as React.CSSProperties)
    : {};
};
