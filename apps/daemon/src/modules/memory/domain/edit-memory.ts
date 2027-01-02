import { MemoryException, MemoryProblem } from './memory.exception.js';

export type MemoryEdit = Readonly<{
  /** Без него `newText` дописывается в конец. */
  oldText?: string;
  /** Пустой удаляет `oldText`. */
  newText: string;
}>;

/**
 * Меняет только свой кусок, а не весь файл: в другом чате агент мог в это же
 * время дописать своё.
 */
export const editMemory = (
  text: string,
  { oldText, newText }: MemoryEdit,
): string => {
  const edited = oldText
    ? replaceOnce(text, oldText, newText)
    : append(text, newText);
  return edited.trim() ? edited : '';
};

const append = (text: string, newText: string): string => {
  const added = newText.replace(/^\n+|\s+$/g, '');
  if (!added) throw invalid('There is nothing to save: newText is empty.');
  // Ответ на прошлый вызов мог потеряться, и агент повторяет его.
  if (`\n${text}\n`.includes(`\n${added}\n`)) return text;
  return `${text}${text && !text.endsWith('\n') ? '\n' : ''}${added}\n`;
};

const replaceOnce = (
  text: string,
  oldText: string,
  newText: string,
): string => {
  const start = text.indexOf(oldText);
  if (start < 0)
    throw invalid(
      `oldText is not in the file, another chat may have changed it. The file now:\n${text}`,
    );
  if (text.indexOf(oldText, start + 1) >= 0)
    throw invalid(
      'oldText is in the file more than once. Add the text around it.',
    );

  const before = text.slice(0, start);
  const after = text.slice(start + oldText.length);
  const leavesEmptyLine =
    !newText && (!before || before.endsWith('\n')) && after.startsWith('\n');
  return before + newText + (leavesEmptyLine ? after.slice(1) : after);
};

const invalid = (message: string): MemoryException =>
  new MemoryException(MemoryProblem.EditInvalid, message);
