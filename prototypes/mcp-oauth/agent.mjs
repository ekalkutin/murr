// Сессия настоящего CLI через тот же ACP-адаптер, что у murr, но в отдельном HOME.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { Readable, Writable } from 'node:stream';

import {
  client,
  methods,
  ndJsonStream,
  PROTOCOL_VERSION,
} from '@agentclientprotocol/sdk/experimental/v2';

const ADAPTERS = `${homedir()}/.local/share/murr/adapters/@agentclientprotocol`;
const RUNTIMES = {
  claude: {
    adapter: `${ADAPTERS}/claude-agent-acp/0.120.1/node_modules/@agentclientprotocol/claude-agent-acp/dist/index.js`,
    mode: 'default',
    environment: (api) => ({
      CLAUDE_CODE_EXECUTABLE: `${homedir()}/.local/bin/claude`,
      ANTHROPIC_BASE_URL: api,
      ANTHROPIC_API_KEY: 'fake',
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
      ENABLE_TOOL_SEARCH: 'false',
    }),
  },
  codex: {
    adapter: `${ADAPTERS}/codex-acp/2.18.0/node_modules/@agentclientprotocol/codex-acp/dist/index.js`,
    mode: 'read-only',
    environment: () => ({
      CODEX_PATH: `${homedir()}/.local/bin/codex`,
      FAKE_KEY: 'fake',
    }),
    config: (api) =>
      `model = "gpt-5"\nmodel_provider = "fake"\n[model_providers.fake]\nname = "fake"\nbase_url = "${api}/v1"\nenv_key = "FAKE_KEY"\nwire_api = "responses"\n`,
  },
};

export const openAgent = async ({ kind, home, api, mcpServers }) => {
  const runtime = RUNTIMES[kind];
  const folder = `${home}/work`;
  mkdirSync(folder, { recursive: true });
  mkdirSync(`${home}/.codex`, { recursive: true });
  if (runtime.config)
    writeFileSync(`${home}/.codex/config.toml`, runtime.config(api));
  const child = spawn(process.execPath, [runtime.adapter], {
    detached: true,
    stdio: ['pipe', 'pipe', 'pipe'],
    env: {
      PATH: process.env.PATH,
      HOME: home,
      CODEX_HOME: `${home}/.codex`,
      ...runtime.environment(api),
    },
  });
  let errors = '';
  child.stderr.on('data', (data) => (errors += data));
  let text = '';
  let idle;
  let approvals = 0;
  const allow = ({ options }) => {
    approvals++;
    return {
      outcome: {
        outcome: 'selected',
        optionId: options.find(({ kind: k }) => k === 'allow_once').optionId,
      },
    };
  };
  const connection = client({ name: 'prototype' })
    .onNotification(methods.client.session.update, ({ params: { update } }) => {
      if (update.sessionUpdate === 'agent_message_chunk')
        text += update.content.text ?? '';
      if (update.sessionUpdate === 'state_update' && update.state === 'idle')
        idle?.();
    })
    .onRequest(methods.client.session.requestPermission, ({ params }) =>
      allow(params),
    )
    .onRequest(methods.client.elicitation.create, () => {
      approvals++;
      return { action: 'accept', content: {} };
    })
    .connect(
      ndJsonStream(Writable.toWeb(child.stdin), Readable.toWeb(child.stdout)),
    );
  const close = () => {
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch {}
  };
  const { agent } = connection;
  try {
    await agent.request(methods.agent.initialize, {
      protocolVersion: PROTOCOL_VERSION,
      info: { name: 'prototype', version: '0' },
      capabilities: { elicitation: { form: {} } },
    });
    const { sessionId } = await agent.request(methods.agent.session.new, {
      cwd: folder,
      additionalDirectories: [],
      mcpServers,
      configOptions: [{ configId: 'mode', type: 'id', value: runtime.mode }],
    });
    return {
      close,
      approvals: () => approvals,
      errors: () => errors,
      ask: async () => {
        text = '';
        const done = new Promise((resolve, reject) => {
          idle = resolve;
          setTimeout(
            () =>
              reject(
                new Error(`${kind}: no answer, ${text} ${errors.slice(-800)}`),
              ),
            25_000,
          ).unref();
        });
        await agent.request(methods.agent.session.prompt, {
          sessionId,
          prompt: [{ type: 'text', text: 'Say the secret word' }],
        });
        await done;
        return text;
      },
    };
  } catch (error) {
    close();
    throw new Error(
      `${kind}: ${error.message} ${JSON.stringify(error.data)} ${errors.slice(-800)}`,
    );
  }
};
