/** What browsers report for keys that go to an input method. */
const INPUT_METHOD_KEY_CODE = 229;

/**
 * Enter picks a word of an input method here. Safari ends the composition
 * before this event, so only the code tells.
 */
export const isComposing = (
  event: Pick<KeyboardEvent, 'isComposing' | 'keyCode'>,
): boolean => event.isComposing || event.keyCode === INPUT_METHOD_KEY_CODE;
