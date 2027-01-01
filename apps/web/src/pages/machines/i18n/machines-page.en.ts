export default {
  title: 'Machines',
  emptyTitle: 'No machines yet',
  emptyDescription: 'The machines that run your agents will appear here.',
  refreshFailed: 'Couldn’t update the statuses. Murr keeps trying.',
  add: 'Add machine',
  pairDescription:
    'Run this command in Ubuntu or WSL on the computer where your agents will work. It installs Murr and pairs the machine.',
  waiting: 'Waiting for the machine. The code works for 10 minutes.',
  codeExpired: 'This code has expired.',
  codeFailed: 'Couldn’t get a code.',
  newCode: 'Get a new code',
  pairedTitle: '“{{name}}” is paired',
  pairedOffline:
    'Murr is starting. If the machine is not online in a minute, run this command on it.',
  pairedOnline: 'The machine is online.',
  copy: 'Copy command',
  done: 'Done',
  cancel: 'Cancel',
  online: 'Online',
  unknownStatus: 'Status unknown',
  offlineSince:
    'Offline since {{moment}}. Check that the computer is on and Murr is running.',
  neverSeen:
    'Has not connected yet. Run ~/.local/bin/murr service install on it.',
  unpair: 'Unpair',
  unpairMachine: 'Unpair {{name}}',
  unpairTitle: 'Unpair “{{name}}”?',
  unpairDescription:
    'The machine will lose access to Murr. To bring it back, you will need a new code.',
};
