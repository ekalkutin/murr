/** What a result means, the same on the page, in the copied text and in the terminal. */
import {
  externalAddresses,
  isSameExternalAddress,
  MACHINE_TRIES_MS,
  MIN_OVERLAP_MS,
  PRESS_WITHIN_SECONDS,
  type AttemptResult,
  type Failure,
  type Mode,
  type PageReport,
  type PathKind,
} from './shared.ts';

const VPN_SETUP =
  'Машина выходит в интернет через VPN; домашняя сеть без VPN не проверена.';

const MODE_NAMES: Record<Mode, string> = {
  computer: 'Компьютер',
  wifi: 'Телефон, тот же Wi-Fi',
  mobile: 'Телефон, мобильный интернет',
};

const PATH_NAMES: Record<PathKind, string> = {
  loopback: 'внутри компьютера',
  lan: 'по локальной сети',
  internet: 'через интернет',
  vpn: 'через VPN',
  relay: 'через посредника (TURN)',
};

const FAILURE_NAMES: Record<Failure, string> = {
  'no-webrtc':
    'Браузер не умеет WebRTC или он отключён. Частая причина на iPhone — режим блокировки.',
  signalling:
    'Страница не смогла обменяться данными с машиной. До WebRTC дело не дошло.',
  'no-candidates':
    'Браузер не нашёл ни одного своего адреса. Проверьте сеть, VPN и расширения.',
  'no-external-address':
    'Телефон не узнал свой внешний адрес: ни один STUN-сервер не ответил.',
  'machine-no-external-address':
    'Машина не узнала свой внешний адрес: STUN-серверы ей не ответили. Укажите другой: --stun host:port.',
  'still-home':
    'Телефон всё ещё в домашнем Wi-Fi или за VPN: его внешний адрес не сменился или совпал с адресом машины. Выключите Wi-Fi и VPN на телефоне, дождитесь LTE или 5G.',
  'page-hidden':
    'Экран погас или вы ушли со страницы, и телефон мог потерять свой внешний адрес. Нужен новый код.',
  'checks-failed': 'Адреса есть у обеих сторон, но пакеты не дошли.',
  'handshake-failed':
    'Путь между сторонами найден, но защищённое соединение не установилось. Причина неизвестна.',
  'channel-closed': 'Канал открылся, но оборвался до конца проверки.',
  unknown: 'Неизвестная ошибка страницы.',
};

const NEARBY_CHECKS_FAILED: Record<'computer' | 'wifi', string> = {
  computer:
    'Пакеты не дошли. Если браузер в Windows, а машина в WSL, для первой попытки это ожидаемо: вторая идёт через 127.0.0.1.',
  wifi: 'Пакеты не дошли. Вероятнее всего мешает файрвол или роутер не пускает устройства Wi-Fi друг к другу. О TURN это ничего не говорит.',
};

export type Verdict = {
  /** `invalid` means that the check says nothing about the network. */
  kind: 'good' | 'bad' | 'invalid';
  title: string;
  text: string;
};

const invalid = (text: string, title = 'Проверка не состоялась'): Verdict => ({
  kind: 'invalid',
  title,
  text: `${text} О TURN это ничего не говорит, повторите проверку.`,
});

const overlapMs = (codeEnteredAt: number, page: PageReport) => {
  const { pressedAt = Infinity, endedAt = 0 } = page;
  return (
    Math.min(codeEnteredAt + MACHINE_TRIES_MS, endedAt) -
    Math.max(codeEnteredAt, pressedAt)
  );
};

const judgeMobile = ({ machine, page }: AttemptResult): Verdict => {
  const { isConnected, failure, localCandidates, wifiCandidates = [] } = page!;
  const isNetworkAnswer =
    failure === 'checks-failed' || failure === 'handshake-failed';
  if (!isConnected && !isNetworkAnswer)
    return invalid(FAILURE_NAMES[failure ?? 'unknown']);
  if (!machine)
    return {
      kind: 'invalid',
      title: 'Вывода пока нет',
      text: 'Телефон не знает, вовремя ли ввели код. Включите Wi-Fi, не закрывая страницу: машина получит результат и ответит.',
    };

  if (machine.isRouteChanged)
    return invalid(
      'Во время проверки у машины сменился выход в интернет: VPN включили, выключили или переключили. Начните заново из Wi-Fi.',
    );
  if (machine.egress === 'unknown')
    return invalid(
      'Неясно, через какую сеть машина выходит в интернет. Запустите пробу с --host.',
    );
  if (
    isSameExternalAddress(localCandidates, [
      ...machine.localCandidates,
      ...wifiCandidates,
    ])
  )
    return invalid(FAILURE_NAMES['still-home']);

  const setup = machine.egress === 'vpn' ? ` ${VPN_SETUP}` : '';
  if (isConnected) {
    if (machine.path !== 'internet')
      return invalid(
        `Связь прошла ${machine.path ? PATH_NAMES[machine.path] : 'неизвестным путём'}, а не через мобильный интернет.`,
      );
    if (failure)
      return invalid(
        'Прямой путь нашёлся, но канал оборвался до конца проверки.',
        'Соединение оборвалось',
      );
    return {
      kind: 'good',
      title: 'Прямая связь есть',
      text: `В этой попытке прямая связь открылась без TURN. Это относится только к этому оператору и этой машине.${setup}`,
    };
  }

  if (externalAddresses(machine.localCandidates).length === 0)
    return invalid(FAILURE_NAMES['machine-no-external-address']);
  if (!machine.codeEnteredAt) return invalid('Код не ввели на компьютере.');
  // The first packet has to leave the machine: NAT of an exit node answers a stranger's
  // packet by moving the connection to another port.
  const isPressedFirst = (page!.pressedAt ?? 0) < machine.codeEnteredAt;
  if (
    isPressedFirst ||
    overlapMs(machine.codeEnteredAt, page!) < MIN_OVERLAP_MS
  )
    return invalid(
      `Код и кнопка «Код введён» разошлись по времени. Сначала введите код, затем нажмите кнопку не позже чем через ${PRESS_WITHIN_SECONDS} с.`,
    );
  if (failure === 'handshake-failed')
    return invalid(FAILURE_NAMES['handshake-failed']);
  return {
    kind: 'bad',
    title: 'Прямого пути по IPv4 нет',
    text: `Проверка прошла по правилам, но пакеты не дошли. Если повтор даст то же, этой паре сетей нужен TURN или другой запасной путь. IPv6 не проверялся.${setup}`,
  };
};

export const judge = (result: AttemptResult): Verdict => {
  const { mode, machine, page } = result;
  if (!page) return { kind: 'invalid', title: 'Идёт проверка', text: '' };
  if (mode === 'mobile') return judgeMobile(result);

  const { isConnected, failure } = page;
  if (isConnected && failure)
    return {
      kind: 'bad',
      title: 'Соединение оборвалось',
      text: FAILURE_NAMES[failure],
    };
  if (isConnected)
    return machine?.path === 'vpn'
      ? {
          kind: 'invalid',
          title: 'Соединение есть, но через VPN',
          text: 'Отключите VPN на телефоне и повторите: связь прошла мимо домашней сети.',
        }
      : { kind: 'good', title: 'Соединение есть', text: '' };
  if (failure === 'checks-failed')
    return {
      kind: 'bad',
      title: 'Соединения нет',
      text: NEARBY_CHECKS_FAILED[mode],
    };
  return {
    kind: failure === 'handshake-failed' ? 'bad' : 'invalid',
    title:
      failure === 'handshake-failed'
        ? 'Соединения нет'
        : 'Проверка не состоялась',
    text: FAILURE_NAMES[failure ?? 'unknown'],
  };
};

/** From the code when the channel did not wait for the button. */
const connectMs = ({ machine, page }: AttemptResult) =>
  page?.openedAt && machine?.codeEnteredAt
    ? Math.max(0, page.openedAt - machine.codeEnteredAt)
    : page?.connectMs;

const joinLines = (lines: unknown[]) => lines.filter(Boolean).join('\n');

/** What the owner needs to read. */
export const outcome = (result: AttemptResult) => {
  const { mode, isHinted, machine, page } = result;
  const { roundTripMs, downloadMbps, uploadMbps } = page ?? {};
  const external = externalAddresses(page?.localCandidates ?? []);
  const connectedMs = connectMs(result);
  return joinLines([
    `Проверка: ${MODE_NAMES[mode]}${isHinted ? ', вторая попытка с подсказкой адреса' : ''}`,
    judge(result).text,
    mode === 'mobile' &&
      external.length > 1 &&
      page?.failure !== 'still-home' &&
      `У телефона ${external.length} разных внешних порта: это признак симметричного NAT у оператора. С ним прямая связь по IPv4 обычно невозможна.`,
    page?.detail && `Подробности: ${page.detail}`,
    page?.isConnected &&
      machine?.path &&
      `Путь: ${machine.path === 'relay' ? '' : 'напрямую, '}${PATH_NAMES[machine.path]}`,
    connectedMs !== undefined &&
      `Подключение: ${connectedMs} мс${page?.openedAt ? ' от ввода кода' : ''}`,
    roundTripMs &&
      `Туда и обратно: ${roundTripMs.median} мс, худшее ${roundTripMs.worst} мс`,
    downloadMbps !== undefined &&
      `Скорость: ${downloadMbps} Мбит/с к вам, ${uploadMbps} Мбит/с от вас`,
  ]);
};

const found = (isFound: boolean) => (isFound ? 'найден' : 'не найден');

const pressDelay = ({ machine, page }: AttemptResult) => {
  if (page?.openedAt)
    return 'Канал открылся до кнопки: оператор пропустил пакет машины первым';
  if (!machine?.codeEnteredAt || !page?.pressedAt) return;
  const seconds = Math.round((page.pressedAt - machine.codeEnteredAt) / 1000);
  return seconds < 0
    ? `Кнопку нажали за ${-seconds} с до ввода кода`
    : `Кнопку нажали через ${seconds} с после ввода кода`;
};

export const details = (result: AttemptResult) => {
  const { startedAt, machine, page } = result;
  const hiddenAddress = machine?.hiddenAddress;
  return joinLines([
    `Выбранная пара: ${machine?.selectedPair ?? page?.selectedPair ?? 'нет'}`,
    page && `Адреса браузера: ${page.localCandidates.join(', ') || 'нет'}`,
    page &&
      externalAddresses(page.localCandidates).length === 0 &&
      page.stunErrors.length > 0 &&
      `Ошибки STUN в браузере: ${page.stunErrors.join(', ')}`,
    machine && `Адреса машины: ${machine.localCandidates.join(', ') || 'нет'}`,
    hiddenAddress &&
      `Скрытый адрес браузера (.local): через систему ${found(hiddenAddress.isResolvedBySystem)}, через mDNS ${found(hiddenAddress.isResolvedByMulticast)}`,
    machine?.egress === 'vpn' && 'Интернет машины идёт через VPN',
    pressDelay(result),
    page?.wifiCandidates?.length &&
      `Внешний адрес телефона в Wi-Fi: ${page.wifiCandidates.join(', ')}`,
    `Состояние на машине: ${machine?.state ?? 'неизвестно'}`,
    page && `Браузер: ${page.browser}`,
    `Время: ${startedAt}`,
  ]);
};

export const summarize = (result: AttemptResult) =>
  [judge(result).title, outcome(result), details(result)].join('\n');
