import { Injectable, Logger } from '@nestjs/common';
import { Subject } from 'rxjs';

import {
  LINK_PROTOCOL_VERSION,
  LinkCloseReason,
  LinkLimits,
  LinkRefusal,
  type LinkAnswerDto,
  type LinkOfferDto,
} from '@murr/contracts/daemon/links';
import { admitDevice, MessageStream, type MachineIdentity } from '@murr/link';

import { Chats } from '../../chats/index.js';

import { AllowedDevices, shortId } from './allowed-devices.js';
import { CrashGuard } from './crash-guard.js';
import { PeerConnector, UdpPortBusy, type Peer } from './ports/index.js';
import { RateLimit } from './rate-limit.js';

/** Столько молчит вкладка, которую уже закрыли, а живая отвечает чаще. */
const ABANDONED_MS = 6_000;

type LinkedMachine = MachineIdentity &
  Readonly<{ sign: (text: string) => string }>;

type Link = {
  readonly deviceId: string;
  readonly createdAt: number;
  peer: Peer | null;
  stream: MessageStream | null;
};

/** Канал, который ещё не открылся, молчит с самого начала. */
const silenceMsOf = ({ stream, createdAt }: Link): number =>
  stream?.silenceMs ?? performance.now() - createdAt;

const refused = (
  reason: Exclude<LinkRefusal, typeof LinkRefusal.UdpPortBusy>,
): LinkAnswerDto => ({
  status: 'refused',
  reason,
  protocolVersion: LINK_PROTOCOL_VERSION,
});

/**
 * Прямые связи устройств с этой машиной. Сервер нужен только для того, чтобы
 * открыть новую: открытые от него не зависят.
 */
@Injectable()
export class Links {
  private readonly logger = new Logger('Links');
  private readonly links = new Set<Link>();
  private readonly offerLimits = new Map<string, RateLimit>();
  private machine: LinkedMachine | null = null;

  constructor(
    private readonly devices: AllowedDevices,
    private readonly connector: PeerConnector,
    private readonly crashes: CrashGuard,
    private readonly chats: Chats,
  ) {
    devices.changes.subscribe(() => this.closeRevoked());
  }

  public open(machine: LinkedMachine): void {
    this.crashes.start();
    if (this.machine?.id !== machine.id) this.close();
    this.machine = machine;
  }

  public close(): void {
    this.machine = null;
    this.offerLimits.clear();
    for (const link of this.links) this.drop(link, LinkCloseReason.Done);
    this.crashes.stop();
  }

  /** Ошибок не бросает: устройство должно узнать, почему связи не будет. */
  public async answer(offer: LinkOfferDto): Promise<LinkAnswerDto> {
    if (offer.protocolVersion !== LINK_PROTOCOL_VERSION)
      return refused(LinkRefusal.ProtocolUnsupported);

    // Список с новым устройством мог прийти прямо перед предложением.
    await this.devices.settled();
    const { machine } = this;
    const { deviceId } = offer;
    if (!machine || !this.devices.keyOf(deviceId))
      return this.refuseDevice(deviceId);
    if (this.crashes.isTripped) return refused(LinkRefusal.Unavailable);
    if (!this.takeOffer(deviceId) || !this.makeRoom(deviceId))
      return refused(LinkRefusal.TooManyLinks);

    const link: Link = {
      deviceId,
      createdAt: performance.now(),
      peer: null,
      stream: null,
    };
    this.links.add(link);
    this.crashes.watch();
    try {
      this.connector.load();
    } catch (error) {
      this.remove(link);
      this.logger.error('WebRTC does not work on this machine', error);
      return refused(LinkRefusal.Unavailable);
    }
    try {
      const peer = await this.connector.connect(offer.sdp);
      link.peer = peer;
      // Пока искали адреса, устройство могли отозвать, а машину отвязать.
      if (!this.links.has(link)) {
        peer.close();
        peer.opened.catch(() => {});
        return this.refuseDevice(deviceId);
      }
      void this.serve(link, peer, offer.sessionId, machine);
      return {
        status: 'accepted',
        sdp: peer.answerSdp,
        network: peer.network,
      };
    } catch (error) {
      this.remove(link);
      this.logger.warn(
        `Could not answer device ${shortId(deviceId)}: ${error}`,
      );
      if (error instanceof UdpPortBusy)
        return {
          status: 'refused',
          reason: LinkRefusal.UdpPortBusy,
          udpPort: error.port,
          protocolVersion: LINK_PROTOCOL_VERSION,
        };
      return refused(LinkRefusal.OfferInvalid);
    }
  }

  private async serve(
    link: Link,
    peer: Peer,
    sessionId: string,
    machine: LinkedMachine,
  ): Promise<void> {
    const name = `Device ${shortId(link.deviceId)}`;
    let limit: NodeJS.Timeout | undefined;
    try {
      const { channel, channelBinding, path } = await peer.opened;
      if (!this.links.has(link)) return channel.close();

      const stream = new MessageStream(channel, {
        receiveBytes: LinkLimits.unverifiedBytes,
        unsentBytes: LinkLimits.unsentBytes,
      });
      link.stream = stream;
      limit = setTimeout(() => stream.close(), LinkLimits.verificationMs);
      await admitDevice(
        stream,
        machine.sign,
        // Канал открыли для одного устройства, другому он не достанется.
        (id) => (id === link.deviceId ? this.devices.keyOf(id) : null),
        { sessionId, machine, channelBinding },
      );
      clearTimeout(limit);
      stream.allow({
        receiveBytes: LinkLimits.commandBytes,
        unsentBytes: LinkLimits.unsentBytes,
      });
      this.logger.log(`${name} is connected, ${path}`);
      const reason = await this.serveChats(stream);
      this.logger.log(`${name} is disconnected: ${reason}`);
    } catch (error) {
      this.logger.warn(
        `${name} did not connect: ${error instanceof Error ? error.message : error}`,
      );
    } finally {
      clearTimeout(limit);
      this.drop(link, LinkCloseReason.Done);
    }
  }

  /** Завершается, когда канал закрылся. */
  private serveChats(stream: MessageStream): Promise<LinkCloseReason> {
    const { promise, resolve } = Promise.withResolvers<LinkCloseReason>();
    const commands = new Subject<unknown>();
    const limit = new RateLimit(
      LinkLimits.commandsPerSecond,
      LinkLimits.commandsAtOnce,
    );
    const fail = (error: unknown) => {
      this.logger.error('A link failed', error);
      stream.close(LinkCloseReason.ChatsUnavailable);
    };

    try {
      this.chats.connect(commands).subscribe({
        next: (event) => stream.send(event),
        error: fail,
        complete: () => stream.close(),
      });
    } catch (error) {
      this.logger.warn(error instanceof Error ? error.message : error);
      stream.close(LinkCloseReason.ChatsUnavailable);
    }
    stream.listen({
      onMessage: (command) => {
        if (!limit.take())
          return stream.close(LinkCloseReason.ProtocolViolated);
        try {
          commands.next(command);
        } catch (error) {
          fail(error);
        }
      },
      onClosed: (reason) => {
        commands.complete();
        resolve(reason);
      },
    });
    return promise;
  }

  private takeOffer(deviceId: string): boolean {
    const limit =
      this.offerLimits.get(deviceId) ??
      new RateLimit(
        LinkLimits.offersPerMinute / 60,
        LinkLimits.offersPerMinute / 2,
      );
    this.offerLimits.set(deviceId, limit);
    return limit.take();
  }

  /**
   * Закрытая вкладка или перезагруженная страница могла не попрощаться. Её связь
   * уступает место новой, живые не трогаем.
   */
  private makeRoom(deviceId: string): boolean {
    const own = [...this.links].filter((link) => link.deviceId === deviceId);
    const isFull = own.length >= LinkLimits.linksPerDevice;
    if (!isFull && this.links.size < LinkLimits.linksPerMachine) return true;

    const [abandoned] = (isFull ? own : [...this.links])
      .filter((link) => silenceMsOf(link) > ABANDONED_MS)
      .toSorted((one, other) => silenceMsOf(other) - silenceMsOf(one));
    if (!abandoned) return false;
    this.drop(abandoned, LinkCloseReason.Done);
    return true;
  }

  private closeRevoked(): void {
    for (const link of this.links)
      if (!this.devices.keyOf(link.deviceId))
        this.drop(link, LinkCloseReason.DeviceRefused);
  }

  private refuseDevice(deviceId: string): LinkAnswerDto {
    return refused(
      this.devices.isRevoked(deviceId)
        ? LinkRefusal.DeviceRevoked
        : LinkRefusal.DeviceUnknown,
    );
  }

  private remove(link: Link): void {
    if (this.links.delete(link) && this.links.size === 0)
      this.crashes.release();
  }

  private drop(link: Link, reason: LinkCloseReason): void {
    this.remove(link);
    // Канал закроет и соединение, но сначала отправит причину.
    if (link.stream) link.stream.close(reason);
    else link.peer?.close();
  }
}
