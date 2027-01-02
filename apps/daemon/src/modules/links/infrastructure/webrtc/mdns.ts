import { createSocket } from 'node:dgram';
import { networkInterfaces } from 'node:os';

const ADDRESS = '224.0.0.251';
const PORT = 5353;
const TIMEOUT_MS = 5_000;
const REPEAT_MS = 1_000;
const TYPE_A = 1;
const HEADER_BYTES = 12;

const encodeName = (name: string): Buffer =>
  Buffer.concat([
    ...name.split('.').map((label) => {
      const bytes = Buffer.from(label);
      return Buffer.concat([Buffer.of(bytes.length), bytes]);
    }),
    Buffer.of(0),
  ]);

const queryFor = (name: Buffer): Buffer => {
  const header = Buffer.alloc(HEADER_BYTES);
  header.writeUInt16BE(1, 4);
  return Buffer.concat([header, name, Buffer.from([0, TYPE_A, 0, 1])]);
};

/** Ответ на одно имя: имя, тип, класс, срок, длина, адрес. */
export const readMdnsAnswer = (
  message: Buffer,
  name: string,
): string | null => {
  const encoded = encodeName(name.toLowerCase());
  const start = message.indexOf(encoded);
  const record = start + encoded.length;
  const isAnswer =
    start >= HEADER_BYTES &&
    message.readUInt16BE(6) > 0 &&
    message.length >= record + 14 &&
    message.readUInt16BE(record) === TYPE_A &&
    message.readUInt16BE(record + 8) === 4;
  return isAnswer ? message.subarray(record + 10, record + 14).join('.') : null;
};

/**
 * Спрашивает домашнюю сеть, чей это адрес. Без Avahi система имён `.local` не
 * находит. Возвращает `null`, если никто не ответил.
 */
export const resolveMdns = (name: string): Promise<string | null> => {
  const { promise, resolve } = Promise.withResolvers<string | null>();
  const socket = createSocket({ type: 'udp4', reuseAddr: true });
  const query = queryFor(encodeName(name));
  const addresses = Object.values(networkInterfaces())
    .flatMap((own) => own ?? [])
    .filter(({ family, internal }) => family === 'IPv4' && !internal)
    .map(({ address }) => address);

  const ask = () => {
    for (const address of addresses)
      try {
        socket.setMulticastInterface(address);
        socket.send(query, PORT, ADDRESS, () => {});
      } catch {
        // Не у каждой сети есть многоадресная рассылка.
      }
  };
  const finish = (address: string | null) => {
    clearTimeout(limit);
    clearInterval(repeat);
    socket.removeAllListeners('message');
    socket.close();
    resolve(address);
  };
  const limit = setTimeout(() => finish(null), TIMEOUT_MS);
  const repeat = setInterval(ask, REPEAT_MS);
  // Остановке daemon поиск не мешает.
  for (const handle of [socket, limit, repeat]) handle.unref();

  socket.once('error', () => finish(null));
  socket.on('message', (message) => {
    const address = readMdnsAnswer(message, name);
    if (address) finish(address);
  });
  socket.bind(PORT, () => {
    for (const address of addresses)
      try {
        socket.addMembership(ADDRESS, address);
      } catch {
        // То же самое.
      }
    ask();
  });
  return promise;
};
