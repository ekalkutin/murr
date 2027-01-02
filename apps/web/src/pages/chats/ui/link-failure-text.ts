import { LinkProblem, NoPathReason, type LinkFailure } from '@murr/link/client';

import { useMessages } from '../../../shared/i18n';

const TITLES = {
  [LinkProblem.MachineOffline]: 'machineOfflineTitle',
  [LinkProblem.NoDirectPath]: 'noPathTitle',
  [LinkProblem.MachineOutdated]: 'machineOutdatedTitle',
} as const;

const TEXTS = {
  [LinkProblem.ServerUnreachable]: 'serverUnreachable',
  [LinkProblem.SignedOut]: 'signedOut',
  [LinkProblem.MachineOffline]: 'machineOffline',
  [LinkProblem.MachineNotFound]: 'machineNotFound',
  [LinkProblem.MachineNotAnswering]: 'machineNotAnswering',
  [LinkProblem.MachineOutdated]: 'machineOutdated',
  [LinkProblem.ClientOutdated]: 'clientOutdated',
  [LinkProblem.TooManyLinks]: 'tooManyLinks',
  [LinkProblem.MachineUnable]: 'machineUnable',
  [LinkProblem.ChatsUnavailable]: 'chatsUnavailable',
  [LinkProblem.ChannelLost]: 'channelLost',
  [LinkProblem.MachineNotVerified]: 'machineNotVerified',
  [LinkProblem.DeviceRefused]: 'deviceRefused',
  [LinkProblem.BrowserUnsupported]: 'browserUnsupported',
  [LinkProblem.BrowserOutdated]: 'browserOutdated',
} as const;

const NO_PATH_TEXTS = {
  [NoPathReason.LocalNetworkDenied]: 'localNetworkDenied',
  [NoPathReason.DeviceUdpBlocked]: 'deviceUdpBlocked',
  [NoPathReason.MachineFirewall]: 'machineFirewall',
  [NoPathReason.MachineUdpBlocked]: 'machineUdpBlocked',
  [NoPathReason.DeviceNatStrict]: 'deviceNatStrict',
  [NoPathReason.MachineNatStrict]: 'machineNatStrict',
  [NoPathReason.PacketsBlocked]: 'packetsBlocked',
} as const;

/** A VPN does not help here. */
const WITHOUT_VPN: ReadonlySet<NoPathReason> = new Set([
  NoPathReason.LocalNetworkDenied,
  NoPathReason.MachineFirewall,
]);

/** A machine in a cloud does not know that its address is public. */
const MAYBE_CLOUD: ReadonlySet<NoPathReason> = new Set([
  NoPathReason.DeviceNatStrict,
  NoPathReason.MachineNatStrict,
  NoPathReason.PacketsBlocked,
]);

const SUGGESTED_PORT = 41000;

export const useLinkFailureText = (
  failure: LinkFailure,
  machine: string,
): { title: string; text: string } => {
  const t = useMessages('chats');
  const { problem } = failure;
  const title = t(
    problem in TITLES
      ? TITLES[problem as keyof typeof TITLES]
      : 'linkFailedTitle',
    { machine },
  );
  if (problem !== LinkProblem.NoDirectPath)
    return { title, text: t(TEXTS[problem]) };

  const { reason, machineUdpPort } = failure;
  const openPort = machineUdpPort
    ? t('openPort', { port: machineUdpPort })
    : t('chooseAndOpenPort', { port: SUGGESTED_PORT });
  const sentences = [
    t(NO_PATH_TEXTS[reason]),
    !WITHOUT_VPN.has(reason) && t('useVpn'),
    reason === NoPathReason.MachineFirewall && openPort,
    MAYBE_CLOUD.has(reason) && `${t('inCloud')} ${openPort}`,
  ];
  return { title, text: sentences.filter(Boolean).join(' ') };
};
