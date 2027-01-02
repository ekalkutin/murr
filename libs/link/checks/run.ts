/* oxlint-disable no-console */
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import { connect, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import { rolldown } from 'rolldown';

import { scenarios } from './scenarios.ts';
import { until, withStage } from './stage.ts';

/**
 * Real links: the built server and daemon and a real browser, each scenario in
 * networks of its own. Needs Docker, nftables and built `server` and `daemon`.
 */
const { values } = parseArgs({
  options: {
    only: { type: 'string', default: '' },
    jobs: { type: 'string', default: '6' },
    // Set by the script itself for a process inside the namespaces.
    scenario: { type: 'string' },
  },
});

const SERVER = join(import.meta.dirname, '../../../apps/server');

const startServer = async (directory: string) => {
  const container = `murr-link-check-${process.pid}`;
  const docker = (...args: string[]) =>
    execFileSync('docker', args, { encoding: 'utf8' }).trim();
  docker(
    'run',
    '--rm',
    '-d',
    '--name',
    container,
    '-p',
    '127.0.0.1::5432',
    '-e',
    'POSTGRES_USER=murr',
    '-e',
    'POSTGRES_PASSWORD=murr',
    'postgres:18',
  );
  const port = 20_000 + Math.floor(Math.random() * 10_000);
  const env = {
    ...process.env,
    DATABASE_URL: `postgresql://murr:murr@${docker('port', container, '5432')}/murr`,
    JWT_SECRET: randomBytes(32).toString('hex'),
    PORT: String(port),
  };
  await until('Postgres отвечает', () => {
    try {
      // The image restarts Postgres once, over TCP it answers only after that.
      docker('exec', container, 'pg_isready', '-h', '127.0.0.1', '-U', 'murr');
      return true;
    } catch {
      return false;
    }
  });
  execFileSync(process.execPath, ['build/migrate.js'], { cwd: SERVER, env });
  const server = spawn(process.execPath, ['build/main.js'], {
    cwd: SERVER,
    env,
    stdio: 'ignore',
  });
  await until('сервер отвечает', () =>
    fetch(`http://127.0.0.1:${port}/api/health`).then(
      ({ ok }) => ok,
      () => false,
    ),
  );

  const socketPath = join(directory, 'server.sock');
  const gate = createServer((socket) => {
    const upstream = connect(port, '127.0.0.1');
    socket.pipe(upstream).pipe(socket);
    for (const side of [socket, upstream])
      side.on('error', () => [socket, upstream].map((one) => one.destroy()));
  }).listen(socketPath);
  // Scenarios have no way to Docker from their namespaces.
  const databasePath = join(directory, 'database.sock');
  const database = createHttpServer(async (incoming, outgoing) => {
    const chunks: Buffer[] = [];
    for await (const chunk of incoming) chunks.push(chunk as Buffer);
    const sql = Buffer.concat(chunks).toString();
    outgoing.end(
      docker('exec', container, 'psql', '-U', 'murr', '-Atc', sql, 'murr'),
    );
  }).listen(databasePath);
  return {
    socketPath,
    databasePath,
    stop: () => {
      database.close();
      gate.close();
      server.kill();
      docker('rm', '-f', container);
    },
  };
};

const buildPage = async (file: string) => {
  const build = await rolldown({
    input: join(import.meta.dirname, 'page.ts'),
    platform: 'browser',
  });
  await build.write({ file, format: 'esm' });
};

const play = async (name: string, env: NodeJS.ProcessEnv) => {
  const { carrier = 'plain', firewall } = scenarios[name]!;
  const startedAt = performance.now();
  const child = spawn(
    'unshare',
    [
      '--user',
      '--map-root-user',
      '--net',
      '--mount',
      '--pid',
      '--fork',
      '--kill-child',
      '--mount-proc',
      'bash',
      join(import.meta.dirname, 'network.sh'),
      process.execPath,
      import.meta.filename,
      '--scenario',
      name,
    ],
    {
      env: {
        ...env,
        CARRIER: carrier,
        MACHINE: firewall ? 'server' : 'home',
        FIREWALL: firewall ?? '',
      },
    },
  );
  let output = '';
  child.stdout.on('data', (data) => (output += data));
  child.stderr.on('data', (data) => (output += data));
  const code = await new Promise((resolve) => child.on('exit', resolve));
  const seconds = Math.round((performance.now() - startedAt) / 1000);
  console.log(
    code === 0
      ? `OK   ${name} (${seconds} с) ${output.trim()}`
      : `FAIL ${name} (${seconds} с)\n${output}`,
  );
  if (code !== 0) process.exitCode = 1;
};

const playAll = async () => {
  const directory = await mkdtemp(join(tmpdir(), 'murr-link-'));
  const page = join(directory, 'page.js');
  const [server] = await Promise.all([startServer(directory), buildPage(page)]);
  const env = {
    ...process.env,
    CHECK_SERVER: server.socketPath,
    CHECK_DATABASE: server.databasePath,
    CHECK_PAGE: page,
  };
  const names = Object.keys(scenarios).filter((name) =>
    new RegExp(values.only).test(name),
  );
  try {
    await Promise.all(
      Array.from({ length: Number(values.jobs) }, async () => {
        for (let name = names.shift(); name; name = names.shift())
          await play(name, env);
      }),
    );
  } finally {
    server.stop();
    await rm(directory, { recursive: true });
  }
};

if (values.scenario) {
  const scenario = scenarios[values.scenario]!;
  await withStage(
    {
      intercept: scenario.intercept ?? false,
      udpPort: scenario.udpPort ?? null,
      wifi: scenario.wifi ?? false,
      vpn: scenario.vpn ?? false,
      silentDns: scenario.silentDns ?? false,
      slowStun: scenario.slowStun ?? false,
    },
    async (stage) => {
      const result = await scenario.play(stage);
      if (result) console.log(result);
    },
  ).catch((error: Error) => {
    console.log(error.message);
    process.exitCode = 1;
  });
  process.exit();
} else await playAll();
