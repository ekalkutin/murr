/** Texts of a result, the same on the page, in the copied text and in the terminal. */
import type { AttemptResult, Failure, Mode, PathKind } from './shared.ts';

export const MODE_NAMES: Record<Mode, string> = {
  computer: 'Компьютер',
  wifi: 'Телефон, тот же Wi-Fi',
  mobile: 'Телефон, мобильный интернет',
};

const PATH_NAMES: Record<PathKind, string> = {
  loopback: 'напрямую, внутри компьютера',
  lan: 'напрямую, по локальной сети',
  internet: 'напрямую, через интернет',
  vpn: 'через VPN — домашнюю сеть это не проверяет',
  relay: 'через посредника (TURN)',
};

export const FAILURE_NAMES: Record<Failure, string> = {
  'no-webrtc':
    'Браузер не умеет WebRTC или он отключён. Частая причина на iPhone — режим блокировки.',
  signalling:
    'Страница не смогла обменяться данными с машиной. До WebRTC дело не дошло.',
  'no-candidates':
    'Браузер не нашёл ни одного своего адреса. Проверьте сеть, VPN и расширения.',
  'no-external-address':
    'Телефон не узнал свой внешний адрес: ни один STUN-сервер не ответил. Прямое соединение даже не проверялось.',
  'checks-failed':
    'Адреса есть у обеих сторон, но пакеты не дошли. Мешает NAT или файрвол.',
  'handshake-failed':
    'Путь между сторонами найден, но защищённое соединение не установилось. Возможно, сеть режет такой трафик.',
  'channel-closed': 'Канал открылся, но оборвался до конца проверки.',
};

const found = (isFound: boolean) => (isFound ? 'найден' : 'не найден');

const joinLines = (lines: unknown[]) => lines.filter(Boolean).join('\n');

export const headline = ({ page, machine }: AttemptResult) => {
  if (!page) return 'Идёт проверка';
  if (!page.isConnected) return 'Соединения нет';
  return machine.path === 'vpn'
    ? 'Соединение есть, но через VPN'
    : 'Соединение есть';
};

/** What the owner needs to read. */
export const outcome = ({ mode, isHinted, machine, page }: AttemptResult) => {
  const { roundTripMs, downloadMbps, uploadMbps } = page ?? {};
  return joinLines([
    `Проверка: ${MODE_NAMES[mode]}${isHinted ? ', вторая попытка с подсказкой адреса' : ''}`,
    page?.failure && `Причина: ${FAILURE_NAMES[page.failure]}`,
    page?.failure === 'handshake-failed' &&
      mode === 'mobile' &&
      'Проверьте, что ввели код на компьютере до нажатия кнопки.',
    page?.detail && `Подробности: ${page.detail}`,
    page?.isConnected && machine.path && `Путь: ${PATH_NAMES[machine.path]}`,
    page?.connectMs !== undefined && `Подключение: ${page.connectMs} мс`,
    roundTripMs &&
      `Туда и обратно: ${roundTripMs.median} мс, худшее ${roundTripMs.worst} мс`,
    downloadMbps !== undefined &&
      `Скорость: ${downloadMbps} Мбит/с к вам, ${uploadMbps} Мбит/с от вас`,
  ]);
};

export const details = ({ startedAt, machine, page }: AttemptResult) => {
  const { hiddenAddress } = machine;
  const hasExternalAddress = page?.localCandidates.some((candidate) =>
    candidate.startsWith('srflx'),
  );
  return joinLines([
    `Выбранная пара: ${machine.selectedPair ?? page?.selectedPair ?? 'нет'}`,
    page && `Адреса браузера: ${page.localCandidates.join(', ') || 'нет'}`,
    page &&
      !hasExternalAddress &&
      page.stunErrors.length > 0 &&
      `Ошибки STUN в браузере: ${page.stunErrors.join(', ')}`,
    `Адреса машины: ${machine.localCandidates.join(', ') || 'нет'}`,
    hiddenAddress &&
      `Скрытый адрес браузера (.local): через систему ${found(hiddenAddress.isResolvedBySystem)}, через mDNS ${found(hiddenAddress.isResolvedByMulticast)}`,
    machine.isInternetViaVpn && 'Интернет машины идёт через VPN',
    `Состояние на машине: ${machine.state}`,
    page && `Браузер: ${page.browser}`,
    `Время: ${startedAt}`,
  ]);
};

export const summarize = (result: AttemptResult) =>
  [headline(result), outcome(result), details(result)].join('\n');
