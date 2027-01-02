/** Longer than a double tap. */
const DOUBLE_TAP_MS = 500;

export const IconPress = {
  Open: 'open',
  Close: 'close',
  Ignore: 'ignore',
} as const;
export type IconPress = (typeof IconPress)[keyof typeof IconPress];

type Press = {
  isTouch: boolean;
  isOpen: boolean;
  openForMs: number;
};

/** A finger does not see the cross before it touches the icon of a tab. */
export const iconPress = ({ isTouch, isOpen, openForMs }: Press): IconPress => {
  if (!isTouch) return IconPress.Close;
  if (!isOpen) return IconPress.Open;
  return openForMs < DOUBLE_TAP_MS ? IconPress.Ignore : IconPress.Close;
};
