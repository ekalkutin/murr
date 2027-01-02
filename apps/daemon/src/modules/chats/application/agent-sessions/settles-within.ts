/** Возвращает `false`, если за это время promise так и не завершился. */
export const settlesWithin = async (
  promise: Promise<unknown>,
  timeoutMs: number,
): Promise<boolean> => {
  const timeout = Promise.withResolvers<boolean>();
  const timer = setTimeout(() => timeout.resolve(false), timeoutMs);
  const settled = promise.then(
    () => true,
    () => true,
  );
  try {
    return await Promise.race([settled, timeout.promise]);
  } finally {
    clearTimeout(timer);
  }
};
