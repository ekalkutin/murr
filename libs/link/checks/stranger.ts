/* oxlint-disable no-console */
import { randomBytes } from 'node:crypto';
import { createSocket } from 'node:dgram';
import { setTimeout as sleep } from 'node:timers/promises';

/** Somebody in the same network who has found the UDP ports of the machine. */
const [address, ...ports] = process.argv.slice(2);
const socket = createSocket('udp4');
let answers = 0;
socket.on('message', () => answers++);

const binding = (attributes: Buffer): Buffer => {
  const header = Buffer.alloc(20);
  header.writeUInt16BE(1, 0);
  header.writeUInt16BE(attributes.length, 2);
  header.writeUInt32BE(0x2112a442, 4);
  randomBytes(12).copy(header, 8);
  return Buffer.concat([header, attributes]);
};
const username = Buffer.from('0006000977726f6e673a6d6521000000', 'hex');
/** Starts of a ClientHello of DTLS 1.2, of SCTP and plain noise. */
const packets = [
  binding(Buffer.alloc(0)),
  binding(username),
  Buffer.concat([
    Buffer.from(
      '16fefd0000000000000000003a0100002e000000000000002efefd',
      'hex',
    ),
    randomBytes(44),
  ]),
  randomBytes(1200),
  Buffer.from('{"command":"subscribe"}'),
];
for (let round = 0; round < 20; round++) {
  for (const port of ports)
    for (const packet of packets) socket.send(packet, Number(port), address);
  await sleep(50);
}
await sleep(1000);
console.log(`answers: ${answers}`);
socket.close();
