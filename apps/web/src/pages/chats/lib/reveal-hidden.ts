/** Invisible characters that reorder or hide text. Joiners of emoji and letters stay. */
const HIDDEN =
  /[\u00ad\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff\u{e0000}-\u{e007f}]|[^\P{Cc}\n\r\t]/gu;

/** Shows in somebody else's text what an agent would read and a person would miss. */
export const revealHidden = (text: string): string =>
  text.replace(
    HIDDEN,
    (character) =>
      `[U+${character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}]`,
  );
