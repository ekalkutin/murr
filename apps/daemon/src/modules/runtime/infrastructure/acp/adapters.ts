import type { AcpAdapter } from './adapter-store.js';

/**
 * Версию и `sha512` показывает `npm view <имя>@<версия> version dist.integrity`.
 * Вместе с адаптером обновите `dependencies` и `minimumVersion` детектора.
 */
export const CLAUDE_CODE_ADAPTER: AcpAdapter = {
  package: {
    name: '@agentclientprotocol/claude-agent-acp',
    version: '0.120.1',
    sha512:
      'nGiRJyubVQaToGCUtegc8QZHwOr/Nobkkq1VEa9PqYwYQehn9IyrxY5VWtyIBOrXTjvDl2mwFoNlAW27Lf9ALA==',
  },
  dependencies: [
    {
      name: '@agentclientprotocol/sdk',
      version: '2.16.0',
      sha512:
        '5OZ8Q5YBQDMjaPyn1K6L1VjnJpPMG8x3szl1a66mKMY3a70mKdyOGoyrwZO3pguxkuM6rvIhRuX+Qr91/lF+gA==',
    },
    {
      name: '@anthropic-ai/claude-agent-sdk',
      version: '0.3.355',
      sha512:
        '17eq37sz6AMnrKjmIcFA840LZX6lUFTYk2NGNtoKPH9zwTeKXs7GkROWNV7lpC8ipIfGERQ/ZhNA8YwKsyfyxQ==',
    },
    {
      name: 'diff',
      version: '9.0.0',
      sha512:
        'svtcdpS8CgJyqAjEQIXdb3OjhFVVYjzGAPO8WGCmRbrml64SPw/jJD4GoE98aR7r25A0XcgrK3F02yw9R/vhQw==',
    },
    {
      name: 'zod',
      version: '4.6.7',
      sha512:
        'g8W2D2kU6a8untc053fX1uVBKzM7yqAxW/3zwk83+6RyF2+SKOuV+c0wBDhUwzV1PaGapmZH+rmcUzPf+3CGwg==',
    },
  ],
};

export const CODEX_ADAPTER: AcpAdapter = {
  package: {
    name: '@agentclientprotocol/codex-acp',
    version: '2.18.0',
    sha512:
      'OXeyd7mG8ZOIGGiW+ZwoW6G6Exm1VC/+UH9gVGKa/PwH50fY4e3zTCccPgpFhYVDs1CbfC7cJIQTdE+M0FyPNg==',
  },
  // Остальное уже собрано в его `dist/index.js`, а CLI у пользователя своя.
  dependencies: [],
};
