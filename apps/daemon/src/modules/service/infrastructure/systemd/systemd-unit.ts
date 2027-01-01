type UnitParams = Readonly<{
  command: string[];
  environment: Record<string, string>;
}>;

/** `%` и `$` systemd подставляет сам, поэтому в путях их нужно удвоить. */
const quote = (value: string) =>
  `"${value.replace(/[\\"]/g, '\\$&').replaceAll('%', '%%')}"`;
const quoteArgument = (value: string) => quote(value).replaceAll('$', '$$$$');

export const systemdUnit = ({ command, environment }: UnitParams): string => {
  const variables = Object.entries(environment).map(
    ([name, value]) => `Environment=${quote(`${name}=${value}`)}\n`,
  );

  // После отвязки daemon завершается без ошибки, и поднимать его не нужно.
  return `[Unit]
Description=Murr daemon

[Service]
ExecStart=${command.map(quoteArgument).join(' ')}
${variables.join('')}Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
`;
};
