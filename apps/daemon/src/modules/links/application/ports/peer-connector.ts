import type { MachineNetworkDto } from '@murr/contracts/daemon/links';
import type { PacketChannel } from '@murr/link';

/** Одна попытка соединиться с устройством. */
export type Peer = Readonly<{
  answerSdp: string;
  network: MachineNetworkDto;
  /** Завершается ошибкой, если прямого пути не нашлось. */
  opened: Promise<
    Readonly<{
      channel: PacketChannel;
      /** Из самого соединения, а не из письма устройства. */
      channelBinding: string;
      /** Для журнала, без адресов. */
      path: string;
    }>
  >;
  close: () => void;
}>;

export abstract class PeerConnector {
  /** Бросает ошибку, если на этой машине WebRTC не работает. */
  public abstract load(): void;
  /**
   * Начинает искать путь и возвращает ответ для устройства. Бросает ошибку, если
   * предложение негодное.
   */
  public abstract connect(offerSdp: string): Promise<Peer>;
}
