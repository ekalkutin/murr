import {
  candidateFields,
  candidatesOf,
  CHUNK_BYTES,
  describeCandidate,
  DOWNLOAD_BYTES,
  encodeAddress,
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
import { details, headline, outcome, summarize } from './summary.ts';

const GATHER_LIMIT_MS = 6000;
const OTHER_STUN_WAIT_MS = 500;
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

  constructor(failure: Failure, detail = '') {
    super(detail);
    this.failure = failure;
  }
}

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
      'секрет в ссылке неверный или устарел, откройте новую ссылку',
    );
  const answer = await response.json();
  if (!response.ok) throw new ProbeError('signalling', answer.error);
  return answer;
};

// Results

const results = new Map<string, AttemptResult>();
const openDetails = new Set<string>();
const undelivered = new Map<string, PageReport>();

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
      title.textContent = headline(result);
      title.className = !result.page!.isConnected
        ? 'bad'
        : result.machine.path === 'vpn'
          ? 'vpn'
          : 'good';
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
      if (undelivered.has(result.id)) {
        const note = document.createElement('p');
        note.className = 'dim';
        note.textContent =
          'На машину результат ещё не попал. Включите Wi-Fi и не закрывайте страницу.';
        card.append(note);
      }
      return card;
    });
  element('results').replaceChildren(...cards);
};

const deliver = async () => {
  for (const [id, report] of undelivered) {
    try {
      const result = await api<AttemptResult>('report', { id, report }, 3000);
      undelivered.delete(id);
      results.set(id, result);
      renderResults();
    } catch {
      return;
    }
  }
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
};

const openLink = async (mode: Mode, isHinted = false): Promise<Link> => {
  if (typeof RTCPeerConnection === 'undefined')
    throw new ProbeError('no-webrtc');
  const offer = await api<AttemptOffer>('attempt', { mode, isHinted });
  let peer: RTCPeerConnection;
  try {
    peer = new RTCPeerConnection({
      iceServers: [{ urls: stunServers.map((server) => `stun:${server}`) }],
    });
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

const gather = async ({ peer }: Link, answer: RTCSessionDescriptionInit) => {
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
  await peer.setLocalDescription(answer);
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
 * `connect` returns the moment from which the connection time counts.
 */
const run = async (link: Link, connect: () => Promise<number>) => {
  const { peer, offer } = link;
  const report: PageReport = {
    isConnected: false,
    localCandidates: [],
    stunErrors: [],
    browser: navigator.userAgent,
  };
  let channel: RTCDataChannel | undefined;
  try {
    const startedAt = await connect();
    channel = await waitForChannel(link);
    report.isConnected = true;
    report.connectMs = Math.round(performance.now() - startedAt);
    report.selectedPair = await selectedPair(peer);
    showProgress('Канал открыт. Измеряю задержку и скорость…');
    Object.assign(report, await measure(channel));
  } catch (error) {
    if (!(error instanceof ProbeError)) throw error;
    report.failure = error.failure;
    report.detail = error.message || undefined;
  }
  report.localCandidates = candidatesOf(peer.localDescription?.sdp ?? '').map(
    describeCandidate,
  );
  report.stunErrors = [...link.stunErrors];
  const delivered =
    channel?.readyState === 'open'
      ? await deliverOverChannel(channel, report)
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
    machine: {
      state: 'ещё неизвестно, нет связи с машиной',
      localCandidates: candidatesOf(offer.sdp).map(describeCandidate),
      remoteCandidates: [],
      isInternetViaVpn: false,
    },
    page: report,
  });
  undelivered.set(offer.id, report);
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
  const link = await openLink(mode, isHinted);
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

const waitForNetworkSwitch = async () => {
  for (;;) {
    await click('switched');
    element('switch-status').textContent = 'Проверяю сеть…';
    const isStillNearby = await api('status', {}, 2000).then(
      () => true,
      () => false,
    );
    element('switch-status').textContent = isStillNearby
      ? 'Телефон всё ещё видит машину через Wi-Fi или VPN. Выключите их и нажмите ещё раз.'
      : '';
    if (!isStillNearby) return;
  }
};

const probeMobile = async () => {
  showProgress('Готовлю проверку, не выключайте Wi-Fi…');
  const prepared: { link: Link; answer: RTCSessionDescriptionInit }[] = [];
  while (prepared.length < MOBILE_ATTEMPTS) {
    const link = await openLink('mobile');
    const answer = await link.peer.createAnswer();
    await api('answer', { id: link.offer.id, sdp: answer.sdp });
    prepared.push({ link, answer });
  }
  showProgress();
  show('steps');
  show('switch-step');
  show('code-step', false);
  await waitForNetworkSwitch();
  show('steps', false);
  show('switch-step', false);

  for (const { link, answer } of prepared) {
    showProgress('Узнаю внешний адрес телефона…');
    const candidates = (await gather(link, answer)).map(candidateFields);
    const external = candidates.find(
      ({ type, address }) => type === 'srflx' && !address.includes(':'),
    );
    const report = await run(link, async () => {
      if (candidates.length === 0) throw new ProbeError('no-candidates');
      if (!external) throw new ProbeError('no-external-address');
      element('code').textContent = encodeAddress(
        external.address,
        external.port,
        link.offer.id,
      );
      showProgress();
      show('steps');
      show('code-step');
      await Promise.race([click('entered'), link.channel]);
      show('steps', false);
      show('code-step', false);
      showProgress('Соединяюсь через интернет, это до минуты…');
      const startedAt = performance.now();
      await addMachineCandidates(link);
      return startedAt;
    });
    if (report.isConnected || link === prepared.at(-1)!.link) break;
    showProgress();
    show('start');
    element('mobile').textContent = 'Повторить, не включая Wi-Fi';
    show('wifi', false);
    await click('mobile');
    show('start', false);
  }
  for (const { link } of prepared) link.peer.close();
};

// Buttons and the page of the computer

const buttons = {
  computer: () => probeNearby('computer'),
  wifi: () => probeNearby('wifi'),
  mobile: probeMobile,
};

const showButtons = () => {
  show('steps', false);
  show('start');
  for (const [id, probe] of Object.entries(buttons)) {
    show(id, isComputer === (id === 'computer'));
    element(id).onclick = () => void start(probe);
  }
  element('mobile').textContent = 'Проверить мобильный интернет';
};

const showFailure = (error: unknown) => {
  const { failure, message } =
    error instanceof ProbeError
      ? error
      : new ProbeError('no-webrtc', String(error));
  const id = crypto.getRandomValues(new Uint32Array(1)).join('');
  results.set(id, {
    id,
    startedAt: new Date().toISOString(),
    mode: isComputer ? 'computer' : 'wifi',
    isHinted: false,
    machine: {
      state: 'проверка не началась',
      localCandidates: [],
      remoteCandidates: [],
      isInternetViaVpn: false,
    },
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

const start = async (probe: () => Promise<void>) => {
  show('start', false);
  try {
    await probe();
  } catch (error) {
    showFailure(error);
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

element('code-form').onsubmit = async (event) => {
  event.preventDefault();
  const code = element<HTMLInputElement>('code-input').value;
  const status = element('code-status');
  try {
    const { isAccepted } = await api<{ isAccepted: boolean }>('code', { code });
    status.textContent = isAccepted
      ? 'Код принят. Нажмите на телефоне «Код введён».'
      : 'Код не подошёл. Сверьте его с телефоном.';
    if (isAccepted) element<HTMLInputElement>('code-input').value = '';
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
  const known = JSON.stringify([...results]);
  for (const result of status.results)
    if (!undelivered.has(result.id)) results.set(result.id, result);
  if (known !== JSON.stringify([...results])) renderResults();
};

try {
  await followStatus();
  showButtons();
} catch (error) {
  show('start', false);
  showFailure(error);
}
setInterval(() => {
  if (undelivered.size > 0) void deliver();
  if (isComputer) followStatus().catch(() => undefined);
}, STATUS_INTERVAL_MS);
