import type {
  ReportedRuntimeDto,
  RuntimeKind,
} from '@murr/contracts/server/machines';

/** Об обновлении знает не он, а тот, кто его запускает. */
export type DetectedRuntime = Omit<ReportedRuntimeDto, 'updateStatus'>;

/**
 * Узнаёт, готов ли к работе один вид runtime. Как он устроен, программа это или
 * сервис с ключом, знает только реализация.
 */
export abstract class RuntimeDetector {
  public abstract readonly kind: RuntimeKind;
  /** Бросает ошибку, если проверить не удалось. */
  public abstract detect(): Promise<DetectedRuntime>;
}

export const RUNTIME_DETECTORS = Symbol('RUNTIME_DETECTORS');
