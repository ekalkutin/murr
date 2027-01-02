import { createSocket } from 'node:dgram';
import { once } from 'node:events';

/**
 * С какого адреса система отправила бы пакет в интернет. Меняется вместе с сетью
 * и VPN. Ничего не отправляет, без сети возвращает `null`.
 */
export const outgoingAddress = async (): Promise<string | null> => {
  const socket = createSocket('udp4');
  try {
    socket.connect(9, '1.1.1.1');
    await once(socket, 'connect');
    return socket.address().address;
  } catch {
    return null;
  } finally {
    socket.close();
  }
};
