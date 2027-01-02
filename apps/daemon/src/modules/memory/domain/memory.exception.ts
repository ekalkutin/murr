export const MemoryProblem = {
  /** Файл уже не тот, от которого отталкивался тот, кто его меняет. */
  Changed: 'changed',
  TooLarge: 'too-large',
  /** Тем уже слишком много. */
  Full: 'full',
  /** Вместо файла или папки что-то другое, например ссылка. */
  Unreadable: 'unreadable',
  /** Правка не подходит к тексту: что поправить, сказано в `message`. */
  EditInvalid: 'edit-invalid',
} as const;
export type MemoryProblem = (typeof MemoryProblem)[keyof typeof MemoryProblem];

/** Текст ошибки читает и агент, поэтому он на английском и говорит, что делать. */
export class MemoryException extends Error {
  constructor(
    public readonly problem: MemoryProblem,
    message: string,
  ) {
    super(message);
  }
}
