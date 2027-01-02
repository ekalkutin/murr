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
  [NoPathReason.LocalNetworkDenied]: 'allowLocalNetwork',
  [NoPathReason.DeviceUdpBlocked]: 'changeNetwork',
  [NoPathReason.MachineFirewall]: 'machineFirewall',
  [NoPathReason.MachineUdpBlocked]: 'machineUdpBlocked',
  [NoPathReason.DeviceNatStrict]: 'changeNetwork',
  [NoPathReason.MachineNatStrict]: 'useVpn',
  [NoPathReason.PacketsBlocked]: 'useVpn',
} as const;

export const useLinkFailureText = (
  failure: LinkFailure,
  machine: string,
): { title: string; text: string } => {
  const t = useMessages('chats');
  const { problem } = failure;
  const title =
    problem in TITLES
      ? TITLES[problem as keyof typeof TITLES]
      : 'linkFailedTitle';
  const text =
    problem === LinkProblem.NoDirectPath
      ? NO_PATH_TEXTS[failure.reason]
      : TEXTS[problem];

  return { title: t(title, { machine }), text: t(text) };
};
