import {
  candidatesOf,
  CHUNK_BYTES,
  describeCandidate,
  DOWNLOAD_BYTES,
  encodeAddress,
  externalAddresses,
  isSameExternalAddress,
  PRESS_WITHIN_SECONDS,
  SECRET_HEADER,
  UPLOAD_BYTES,
  withoutCandidates,
  type AttemptOffer,
  type AttemptResult,
  type ChannelCommand,
  type ChannelReply,
  type Failure,
  type Mode,
  type PageReport,
  type Status,
} from './shared.ts';
import { details, judge, outcome, summarize } from './summary.ts';

const GATHER_LIMIT_MS = 6000;
// Answers of two servers show whether the carrier gives a port to each of them.
const OTHER_STUN_WAIT_MS = 1500;
const CONNECT_LIMIT_MS = 45_000;
const SILENCE_LIMIT_MS = 10_000;
const REQUEST_LIMIT_MS = 10_000;
const STATUS_INTERVAL_MS = 2000;
const PINGS = 20;
const SEND_BUFFER_BYTES = 1024 * 1024;
// A failed check uses up its connection, and without Wi-Fi a new one cannot be made.
const MOBILE_ATTEMPTS = 3;

const secret = location.hash.slice(1);
const isComputer = ['localhost', '127.0.0.1'].includes(location.hostname);
const stunServers = document
  .querySelector<HTMLMetaElement>('meta[name=stun]')!
  .content.split(' ')
  .filter(Boolean);

const iceServers = [{ urls: stunServers.map((server) => `stun:${server}`) }];

const element = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;

const show = (id: string, isVisible = true) => {
  element(id).hidden = !isVisible;
};

const showProgress = (text?: string) => {
  show('progress', !!text);
  element('progress').textContent = text ?? '';
};

class ProbeError extends Error {
  failure: Failure;
  /** The machine was reached and refused. */
  isRefused: boolean;

  constructor(failure: Failure, detail = '', isRefused = false) {
    super(detail);
    this.failure = failure;
    this.isRefused = isRefused;
  }
}

const toProbeError = (error: unknown, failure: Failure = 'unknown') =>
  error instanceof ProbeError ? error : new ProbeError(failure, String(error));

const api = async <T>(
  path: string,
  body: unknown = {},
  limitMs = REQUEST_LIMIT_MS,
): Promise<T> => {
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, {
      method: 'POST',
      headers: { [SECRET_HEADER]: secret },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(limitMs),
    });
  } catch {
    throw new ProbeError('signalling', 'машина не отвечает по HTTP');
  }
  if (response.status === 403)
    throw new ProbeError(
      'signalling',
      'секрет в ссылке неверный или пробу перезапустили, откройте новую ссылку',
      true,
    );
  const answer = await response.json();
  if (!response.ok) throw new ProbeError('signalling', answer.error, true);
  return answer;
};

// Results

const results = new Map<string, AttemptResult>();
const openDetails = new Set<string>();
const undelivered = new Map<string, PageReport>();
const refusals = new Map<string, string>();

// Without Wi-Fi the results live only here, and the phone may reload the page.
const STORAGE_KEY = 'murr-probe-undelivered';

const storeUndelivered = () => {
  const kept = [...undelivered.keys()].map((id) => results.get(id));
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(kept));
};

const restoreUndelivered = () => {
  const kept: AttemptResult[] = JSON.parse(
    sessionStorage.getItem(STORAGE_KEY) ?? '[]',
  );
  for (const result of kept) {
    results.set(result.id, result);
    undelivered.set(result.id, result.page!);
  }
};

const copy = async (text: string) => {
  // The phone opens the page over HTTP, where the clipboard API does not exist.
  if (navigator.clipboard) return navigator.clipboard.writeText(text);
  const area = document.createElement('textarea');
  area.value = text;
  document.body.append(area);
  area.select();
  document.execCommand('copy');
  area.remove();
};

const renderResults = () => {
  const cards = [...results.values()]
    .filter(({ page }) => page)
    .toSorted((a, b) => b.startedAt.localeCompare(a.startedAt))
    .map((result) => {
      const card = document.createElement('section');
      const title = document.createElement('h2');
      const verdict = judge(result);
      title.textContent = verdict.title;
      title.className = verdict.kind;
      const text = document.createElement('pre');
      text.textContent = outcome(result);
      const more = document.createElement('details');
      const moreTitle = document.createElement('summary');
      moreTitle.textContent = 'Адреса и подробности';
      const moreText = document.createElement('pre');
      moreText.textContent = details(result);
      more.append(moreTitle, moreText);
      more.open = openDetails.has(result.id);
      more.ontoggle = () =>
        more.open ? openDetails.add(result.id) : openDetails.delete(result.id);
      const button = document.createElement('button');
      button.className = 'quiet';
      button.textContent = 'Скопировать результат';
      button.onclick = async () => {
        await copy(summarize(result));
        button.textContent = 'Скопировано';
      };
      card.append(title, text, more, button);
      const addNote = (content: string) => {
        const note = document.createElement('p');
        note.className = 'dim';
        note.textContent = content;
        card.append(note);
      };
      addNote('В тексте есть внешние IP-адреса, не публикуйте его.');
      const refusal = refusals.get(result.id);
      if (refusal)
        addNote(
          `Машина не приняла результат: ${refusal}. Скопируйте его вручную.`,
        );
      if (undelivered.has(result.id))
        addNote(
          'На машину результат ещё не попал. Включите Wi-Fi и не закрывайте страницу.',
        );
      return card;
    });
  element('results').replaceChildren(...cards);
};

let isDelivering = false;
const deliver = async () => {
  if (isDelivering) return;
  isDelivering = true;
  for (const [id, report] of undelivered) {
    try {
      const result = await api<AttemptResult>('report', { id, report }, 3000);
      results.set(id, result);
      undelivered.delete(id);
    } catch (error) {
      // After a restart the machine does not know the attempt and never will.
      const { isRefused, message } = toProbeError(error);
      if (!isRefused) continue;
      refusals.set(id, message);
      undelivered.delete(id);
    }
    storeUndelivered();
    renderResults();
  }
  isDelivering = false;
};

// One connection

type Link = {
  offer: AttemptOffer;
  mode: Mode;
  isHinted: boolean;
  peer: RTCPeerConnection;
  channel: Promise<RTCDataChannel>;
  stunErrors: Set<string>;
  isRouteFound: boolean;
  /** The machine's clock minus the clock of this device. */
  clockShift: number;
};

const openLink = async (
  mode: Mode,
  { isHinted = false, isFirst = false } = {},
): Promise<Link> => {
  if (typeof RTCPeerConnection === 'undefined')
    throw new ProbeError('no-webrtc');
  const offer = await api<AttemptOffer>('attempt', {
    mode,
    isHinted,
    isFirst,
  });
  const clockShift = offer.sentAt - Date.now();
  let peer: RTCPeerConnection;
  try {
    peer = new RTCPeerConnection({ iceServers });
  } catch (error) {
    throw new ProbeError('no-webrtc', (error as Error).message);
  }
  const link: Link = {
    offer,
    mode,
    isHinted,
    peer,
    channel: new Promise((resolve) => {
      peer.ondatachannel = ({ channel }) => {
        channel.binaryType = 'arraybuffer';
        if (channel.readyState === 'open') resolve(channel);
        else channel.onopen = () => resolve(channel);
      };
    }),
    stunErrors: new Set(),
    isRouteFound: false,
    clockShift,
  };
  peer.addEventListener('iceconnectionstatechange', () => {
    link.isRouteFound ||= ['connected', 'completed'].includes(
      peer.iceConnectionState,
    );
  });
  peer.addEventListener('icecandidateerror', ({ url, errorCode }) => {
    link.stunErrors.add(`${url} (${errorCode})`);
  });
  await peer.setRemoteDescription({
    type: 'offer',
    sdp: withoutCandidates(offer.sdp),
  });
  return link;
};

const gather = async (
  { peer }: Pick<Link, 'peer'>,
  description: RTCSessionDescriptionInit,
) => {
  const isComplete = new Promise<void>((resolve) => {
    setTimeout(resolve, GATHER_LIMIT_MS);
    peer.addEventListener('icegatheringstatechange', () => {
      if (peer.iceGatheringState === 'complete') resolve();
    });
    // A silent STUN server would otherwise hold the whole limit.
    peer.addEventListener('icecandidate', ({ candidate }) => {
      if (candidate?.type === 'srflx') setTimeout(resolve, OTHER_STUN_WAIT_MS);
    });
  });
  await peer.setLocalDescription(description);
  await isComplete;
  return candidatesOf(peer.localDescription!.sdp);
};

const addMachineCandidates = async ({ peer, offer }: Link) => {
  for (const candidate of candidatesOf(offer.sdp))
    await peer.addIceCandidate({ candidate, sdpMid: '0' });
};

const waitForChannel = async (link: Link) => {
  const { peer } = link;
  const failed = new Promise<never>((_, reject) => {
    const fail = () =>
      reject(
        new ProbeError(
          link.isRouteFound ? 'handshake-failed' : 'checks-failed',
        ),
      );
    setTimeout(fail, CONNECT_LIMIT_MS);
    peer.addEventListener('connectionstatechange', () => {
      if (peer.connectionState === 'failed') fail();
    });
  });
  return Promise.race([link.channel, failed]);
};

const selectedPair = async (peer: RTCPeerConnection) => {
  const reports = new Map<string, Record<string, string>>();
  (await peer.getStats()).forEach((report) => reports.set(report.id, report));
  const all = [...reports.values()];
  const transport = all.find(({ type }) => type === 'transport');
  const pair =
    reports.get(transport?.selectedCandidatePairId ?? '') ??
    all.find(
      ({ type, state, nominated }) =>
        type === 'candidate-pair' && state === 'succeeded' && nominated,
    );
  if (!pair) return;
  const describe = (id = '') => {
    const { candidateType, address, port } = reports.get(id) ?? {};
    return `${candidateType} ${address || 'адрес скрыт'}:${port}`;
  };
  return `${describe(pair.localCandidateId)} → ${describe(pair.remoteCandidateId)}`;
};

// Measurements over an open channel

const measure = async (channel: RTCDataChannel) => {
  const send = (command: ChannelCommand) =>
    channel.send(JSON.stringify(command));

  /** Resolves when the handler returns something, fails when the channel goes silent. */
  const receive = <T>(handler: (data: unknown) => T | undefined) =>
    new Promise<T>((resolve, reject) => {
      const fail = (detail: string) => {
        clearTimeout(timer);
        reject(new ProbeError('channel-closed', detail));
      };
      const onSilence = () =>
        fail(`${SILENCE_LIMIT_MS / 1000} с не было данных`);
      let timer = setTimeout(onSilence, SILENCE_LIMIT_MS);
      channel.onclose = () => fail('канал закрыт');
      channel.onmessage = ({ data }) => {
        clearTimeout(timer);
        const result = handler(data);
        if (result === undefined)
          timer = setTimeout(onSilence, SILENCE_LIMIT_MS);
        else resolve(result);
      };
    });

  const roundTrips: number[] = [];
  for (let index = 0; index < PINGS; index++) {
    const pong = receive((data) => {
      const reply: ChannelReply = JSON.parse(String(data));
      return reply.type === 'pong'
        ? performance.now() - reply.sentAt
        : undefined;
    });
    send({ type: 'ping', sentAt: performance.now() });
    roundTrips.push(await pong);
  }
  roundTrips.sort((a, b) => a - b);

  const megabits = (bytes: number, startedAt: number) =>
    Math.round((bytes * 8) / 1000 / (performance.now() - startedAt));

  let downloaded = 0;
  const downloadStartedAt = performance.now();
  const download = receive((data) => {
    if (data instanceof ArrayBuffer) downloaded += data.byteLength;
    return downloaded >= DOWNLOAD_BYTES || undefined;
  });
  send({ type: 'download' });
  await download;
  const downloadMbps = megabits(DOWNLOAD_BYTES, downloadStartedAt);

  const uploadStartedAt = performance.now();
  const upload = receive((data) => {
    const reply: ChannelReply = JSON.parse(String(data));
    return (
      (reply.type === 'received' && reply.bytes >= UPLOAD_BYTES) || undefined
    );
  });
  let left = UPLOAD_BYTES;
  channel.bufferedAmountLowThreshold = SEND_BUFFER_BYTES / 4;
  const pump = () => {
    while (
      left > 0 &&
      channel.readyState === 'open' &&
      channel.bufferedAmount < SEND_BUFFER_BYTES
    ) {
      channel.send(new Uint8Array(CHUNK_BYTES));
      left -= CHUNK_BYTES;
    }
  };
  channel.onbufferedamountlow = pump;
  pump();
  await upload;

  return {
    roundTripMs: {
      median: Math.round(roundTrips[PINGS / 2]!),
      worst: Math.round(roundTrips.at(-1)!),
    },
    downloadMbps,
    uploadMbps: megabits(UPLOAD_BYTES, uploadStartedAt),
  };
};

/** On mobile internet the channel is the only way to the machine. */
const deliverOverChannel = (channel: RTCDataChannel, report: PageReport) =>
  new Promise<AttemptResult | undefined>((resolve) => {
    setTimeout(resolve, 5000);
    channel.onclose = () => resolve(undefined);
    channel.onmessage = ({ data }) => {
      const reply: ChannelReply = JSON.parse(String(data));
      if (reply.type === 'result') resolve(reply.result);
    };
    const command: ChannelCommand = { type: 'report', report };
    channel.send(JSON.stringify(command));
  });

/**
 * Measures and keeps the result, whatever the outcome.
 * `connect` returns the moment from which the connection time counts,
 * or nothing when only the machine knows it.
 * `interrupted` rejects when the attempt stops being valid.
 */
const run = async (
  link: Link,
  connect: (report: PageReport) => Promise<number | undefined>,
  interrupted = new Promise<never>(() => undefined),
) => {
  const { peer, offer } = link;
  const report: PageReport = {
    isConnected: false,
    localCandidates: [],
    stunErrors: [],
    browser: navigator.userAgent,
  };
  let channel: RTCDataChannel | undefined;
  try {
    const startedAt = await connect(report);
    channel = await Promise.race([waitForChannel(link), interrupted]);
    report.isConnected = true;
    if (startedAt !== undefined)
      report.connectMs = Math.round(performance.now() - startedAt);
    report.selectedPair = await selectedPair(peer);
    showProgress('Канал открыт. Измеряю задержку и скорость…');
    Object.assign(report, await measure(channel));
  } catch (error) {
    // A message sent at the moment of closing fails with an error of the browser.
    const { failure, message } = toProbeError(
      error,
      channel ? 'channel-closed' : 'unknown',
    );
    report.failure = failure;
    report.detail = message || undefined;
  }
  report.endedAt = Date.now() + link.clockShift;
  report.localCandidates = candidatesOf(peer.localDescription?.sdp ?? '').map(
    describeCandidate,
  );
  report.stunErrors = [...link.stunErrors];
  const delivered =
    channel?.readyState === 'open'
      ? await deliverOverChannel(channel, report).catch(() => undefined)
      : undefined;
  peer.close();
  if (delivered) {
    results.set(offer.id, delivered);
    renderResults();
    return report;
  }

  results.set(offer.id, {
    id: offer.id,
    startedAt: offer.startedAt,
    mode: link.mode,
    isHinted: link.isHinted,
    page: report,
  });
  undelivered.set(offer.id, report);
  storeUndelivered();
  renderResults();
  await deliver();
  return report;
};

// Computer and Wi-Fi: the page and the machine exchange everything over HTTP

const probeNearby = async (mode: 'computer' | 'wifi', isHinted = false) => {
  showProgress(
    isHinted
      ? 'Не получилось. Пробую ещё раз с подсказкой адреса…'
      : 'Соединяюсь. Если не получится, узнаем примерно через полминуты…',
  );
  const link = await openLink(mode, { isHinted });
  const report = await run(link, async () => {
    const startedAt = performance.now();
    const answer = await link.peer.createAnswer();
    const candidates = await gather(link, answer);
    if (candidates.length === 0) throw new ProbeError('no-candidates');
    await api('answer', {
      id: link.offer.id,
      sdp: link.peer.localDescription!.sdp,
    });
    await addMachineCandidates(link);
    return startedAt;
  });
  // Shows whether only a missing address was in the way.
  if (report.failure === 'checks-failed' && !isHinted)
    await probeNearby(mode, true);
};

// Mobile: everything but the address is exchanged over Wi-Fi, the address is retyped by hand

const click = (id: string) =>
  new Promise<void>((resolve) => {
    element(id).onclick = () => resolve();
  });

const isMachineNearby = () =>
  api('status', {}, 2000).then(
    () => true,
    (error: ProbeError) => {
      if (error.isRefused) throw error;
      return false;
    },
  );

const isOnWifi = () =>
  (navigator as { connection?: { type?: string } }).connection?.type === 'wifi';

const waitForNetworkSwitch = async () => {
  for (;;) {
    await click('switched');
    element('switch-status').textContent = 'Проверяю сеть…';
    const isNearby = await isMachineNearby();
    element('switch-status').textContent = isNearby
      ? 'Телефон всё ещё видит машину через Wi-Fi или VPN. Выключите их и нажмите ещё раз.'
      : isOnWifi()
        ? 'Телефон всё ещё подключён к Wi-Fi. Выключите его и нажмите ещё раз.'
        : '';
    if (!isNearby && !isOnWifi()) return;
  }
};

/** Rejects when the phone may have lost the address that the code carries. */
const watchPhone = () => {
  let interrupt: (error: ProbeError) => void;
  const interrupted = new Promise<never>((_, reject) => (interrupt = reject));
  // Nobody may be waiting when it happens.
  interrupted.catch(() => undefined);
  const onVisibility = () => {
    if (document.hidden) interrupt(new ProbeError('page-hidden'));
  };
  document.addEventListener('visibilitychange', onVisibility);
  return {
    interrupted,
    checkNetwork: () =>
      isMachineNearby().then(
        (isNearby) => isNearby && interrupt(new ProbeError('still-home')),
        () => interrupt(new ProbeError('still-home')),
      ),
    stop: () => document.removeEventListener('visibilitychange', onVisibility),
  };
};

type Prepared = { link: Link; answer: RTCSessionDescriptionInit };

/** External addresses in Wi-Fi: seeing them again means that the phone did not leave. */
const findWifiCandidates = async () => {
  const peer = new RTCPeerConnection({ iceServers });
  peer.createDataChannel('');
  const candidates = await gather({ peer }, await peer.createOffer());
  peer.close();
  return candidates
    .map(describeCandidate)
    .filter((candidate) => candidate.startsWith('srflx'));
};

const probeFromMobile = async (
  { link, answer }: Prepared,
  wifiCandidates: string[],
) => {
  const { interrupted, checkNetwork, stop } = watchPhone();
  showProgress('Узнаю внешний адрес телефона…');
  const report = await run(
    link,
    async (report) => {
      report.wifiCandidates = wifiCandidates;
      const candidates = (await gather(link, answer)).map(describeCandidate);
      if (candidates.length === 0) throw new ProbeError('no-candidates');
      const [external] = externalAddresses(candidates);
      if (!external) throw new ProbeError('no-external-address');
      const machineCandidates = candidatesOf(link.offer.sdp);
      if (
        isSameExternalAddress(candidates, [
          ...machineCandidates.map(describeCandidate),
          ...wifiCandidates,
        ])
      )
        throw new ProbeError('still-home');

      const [address, port] = external.split(':');
      element('code').textContent = encodeAddress(
        address!,
        Number(port),
        link.offer.id,
      );
      showProgress();
      show('steps');
      show('code-step');
      const openedAt = await Promise.race([
        click('entered'),
        link.channel.then(() => Date.now() + link.clockShift),
        interrupted,
      ]);
      show('steps', false);
      show('code-step', false);
      showProgress('Соединяюсь, это до минуты. Не гасите экран…');
      // The machine's packets got through before the phone had sent anything.
      if (openedAt !== undefined) {
        report.openedAt = openedAt;
        await addMachineCandidates(link);
        return;
      }
      report.pressedAt = Date.now() + link.clockShift;
      void checkNetwork();
      const startedAt = performance.now();
      await addMachineCandidates(link);
      return startedAt;
    },
    interrupted,
  );
  stop();
  show('steps', false);
  show('code-step', false);
  showProgress();
  return report;
};

const probeMobile = async () => {
  showProgress('Готовлю проверку, не выключайте Wi-Fi…');
  const prepared: Prepared[] = [];
  while (prepared.length < MOBILE_ATTEMPTS) {
    const link = await openLink('mobile', { isFirst: prepared.length === 0 });
    const machineCandidates = candidatesOf(link.offer.sdp);
    if (
      externalAddresses(machineCandidates.map(describeCandidate)).length === 0
    )
      throw new ProbeError('machine-no-external-address');
    const answer = await link.peer.createAnswer();
    await api('answer', { id: link.offer.id, sdp: answer.sdp });
    prepared.push({ link, answer });
  }
  const wifiCandidates = await findWifiCandidates();
  showProgress();
  show('steps');
  show('switch-step');
  show('code-step', false);
  await waitForNetworkSwitch();
  show('steps', false);
  show('switch-step', false);

  for (const attempt of prepared) {
    const report = await probeFromMobile(attempt, wifiCandidates);
    if ((report.isConnected && !report.failure) || attempt === prepared.at(-1))
      break;
    show('start');
    element('mobile').textContent = 'Повторить на мобильном интернете';
    show('wifi', false);
    await click('mobile');
    show('start', false);
  }
  for (const { link } of prepared) link.peer.close();
};

// Buttons and the page of the computer

const probes: Record<Mode, () => Promise<void>> = {
  computer: () => probeNearby('computer'),
  wifi: () => probeNearby('wifi'),
  mobile: probeMobile,
};

const showButtons = () => {
  show('steps', false);
  show('start');
  for (const mode of Object.keys(probes) as Mode[]) {
    show(mode, isComputer === (mode === 'computer'));
    element(mode).onclick = () => void start(mode);
  }
  element('mobile').textContent = 'Проверить мобильный интернет';
};

const showFailure = (error: unknown, mode: Mode) => {
  const { failure, message } = toProbeError(error);
  const id = crypto.getRandomValues(new Uint32Array(1)).join('');
  results.set(id, {
    id,
    startedAt: new Date().toISOString(),
    mode,
    isHinted: false,
    page: {
      isConnected: false,
      failure,
      detail: message || undefined,
      localCandidates: [],
      stunErrors: [],
      browser: navigator.userAgent,
    },
  });
  renderResults();
};

const start = async (mode: Mode) => {
  show('start', false);
  try {
    await probes[mode]();
  } catch (error) {
    showFailure(error, mode);
  }
  showProgress();
  showButtons();
};

const showWarnings = (warnings: string[]) =>
  element('warnings').replaceChildren(
    ...warnings.map((text) => {
      const warning = document.createElement('p');
      warning.className = 'warning';
      warning.textContent = text;
      return warning;
    }),
  );

let countdown = 0;
element('code-form').onsubmit = async (event) => {
  event.preventDefault();
  const code = element<HTMLInputElement>('code-input').value;
  const status = element('code-status');
  try {
    const { isAccepted } = await api<{ isAccepted: boolean }>('code', { code });
    clearInterval(countdown);
    if (!isAccepted) {
      status.textContent = 'Код не подошёл. Сверьте его с телефоном.';
      return;
    }
    element<HTMLInputElement>('code-input').value = '';
    let left = PRESS_WITHIN_SECONDS;
    const tick = () => {
      status.textContent =
        left > 0
          ? `Код принят. Нажмите на телефоне «Код введён», осталось ${left} с.`
          : 'Время вышло. Если не успели нажать, попытка не считается: дождитесь итога на телефоне и повторите с новым кодом.';
      if (left-- <= 0) clearInterval(countdown);
    };
    tick();
    countdown = window.setInterval(tick, 1000);
  } catch (error) {
    status.textContent = (error as Error).message;
  }
};

const followStatus = async () => {
  const status = await api<Status>('status');
  showWarnings(status.warnings);
  if (!isComputer) return;
  show('phone', !!status.phoneQrSvg);
  if (!element('qr').firstChild && status.phoneQrSvg)
    element('qr').innerHTML = status.phoneQrSvg;
  show('firewall', !!status.firewall);
  for (const [name, command] of Object.entries(status.firewall ?? {}))
    element(`firewall-${name}`).textContent = command;
  const known = JSON.stringify([...results]);
  for (const result of status.results)
    if (!undelivered.has(result.id)) results.set(result.id, result);
  if (known !== JSON.stringify([...results])) renderResults();
};

restoreUndelivered();
renderResults();
try {
  await followStatus();
  showButtons();
} catch (error) {
  show('start', false);
  showFailure(error, isComputer ? 'computer' : 'wifi');
}
setInterval(() => {
  if (undelivered.size > 0) void deliver();
  if (isComputer) followStatus().catch(() => undefined);
}, STATUS_INTERVAL_MS);
