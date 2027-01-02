import type { IncomingMessage } from 'node:http';
import { Readable } from 'node:stream';

import {
  Client,
  extractWWWAuthenticateParams,
  SdkError,
  SdkErrorCode,
  StreamableHTTPClientTransport,
  type Transport,
} from '@modelcontextprotocol/client';
import { Injectable } from '@nestjs/common';

import { McpCheckResult, type McpToolDto } from '@murr/contracts/daemon/chats';

import { MURR_VERSION } from '../../../shared/murr-version.js';
import { outputForLog } from '../../../shared/program-output.js';
import { Executables } from '../../runtime/index.js';
import { McpConnections, type McpCheck } from '../application/ports/index.js';
import {
  isUrlServer,
  secretsOf,
  type McpCommandServer,
  type McpServer,
  type McpUrlServer,
} from '../domain/mcp-server.js';

import {
  McpUpstream,
  send,
  UpstreamException,
  UpstreamProblem,
} from './mcp-upstream.js';
import { StdioTransport } from './stdio-transport.js';

const URL_TIMEOUT_MS = 30_000;
/** `npx` и `uvx` сначала скачивают сервер. */
const COMMAND_TIMEOUT_MS = 120_000;
/** Сервер мог бы листать без конца. */
const PAGES_MAX_COUNT = 50;
const HIDDEN = '[hidden]';
const FORBIDDEN = 403;

const RESULTS: Record<UpstreamProblem, McpCheckResult> = {
  [UpstreamProblem.SignInNeeded]: McpCheckResult.SignInNeeded,
  [UpstreamProblem.SignInUnavailable]: McpCheckResult.Unreachable,
  [UpstreamProblem.KeyRefused]: McpCheckResult.KeyRefused,
  [UpstreamProblem.Unreachable]: McpCheckResult.Unreachable,
  [UpstreamProblem.Moved]: McpCheckResult.Failed,
};

const INITIALIZE = Buffer.from(
  JSON.stringify({
    jsonrpc: '2.0',
    id: 0,
    method: 'initialize',
    params: {
      protocolVersion: '2025-11-25',
      capabilities: {},
      clientInfo: { name: 'murr', version: MURR_VERSION },
    },
  }),
);

@Injectable()
export class McpConnectionsImpl extends McpConnections {
  constructor(
    private readonly upstream: McpUpstream,
    private readonly executables: Executables,
  ) {
    super();
  }

  public override check(server: McpServer): Promise<McpCheck> {
    return isUrlServer(server)
      ? this.checkUrl(server)
      : this.checkCommand(server as McpCommandServer);
  }

  public override async challengeOf(server: McpUrlServer) {
    const nothing = { metadataUrl: null, scope: null };
    try {
      const response = await send(server, {
        method: 'POST',
        headers: {
          accept: 'application/json, text/event-stream',
          'content-type': 'application/json',
        },
        body: INITIALIZE,
        signal: AbortSignal.timeout(URL_TIMEOUT_MS),
      });
      response.destroy();
      const { resourceMetadataUrl, scope } = extractWWWAuthenticateParams(
        new Response(null, {
          headers: {
            'www-authenticate': response.headers['www-authenticate'] ?? '',
          },
        }),
      );
      return {
        metadataUrl: resourceMetadataUrl?.href ?? null,
        scope: scope ?? null,
      };
    } catch (error) {
      if (!(error instanceof UpstreamException)) throw error;
      // Почему он не отвечает, скажет следующий запрос к нему же.
      return nothing;
    }
  }

  private async checkUrl(server: McpUrlServer): Promise<McpCheck> {
    let problem: UpstreamException | null = null;
    let status = 0;
    const request = async (_: unknown, init: RequestInit = {}) => {
      try {
        const answer = await this.upstream.request(server, {
          method: init.method ?? 'GET',
          headers: Object.fromEntries(new Headers(init.headers)),
          body: init.body ? Buffer.from(init.body as string) : undefined,
          signal: init.signal ?? undefined,
        });
        status = answer.statusCode ?? 0;
        return toResponse(answer);
      } catch (error) {
        if (error instanceof UpstreamException) problem ??= error;
        throw error;
      }
    };
    const transport = new StreamableHTTPClientTransport(
      new URL(server.connection.url),
      { fetch: request as typeof fetch },
    );
    try {
      return works(await listTools(transport, URL_TIMEOUT_MS));
    } catch (error) {
      const { problem: reason } = (problem ?? {}) as Partial<UpstreamException>;
      if (reason) return fails(RESULTS[reason], null);
      if (status === FORBIDDEN && server.connection.headers.length)
        return fails(McpCheckResult.KeyRefused, null);
      return isTimeout(error)
        ? fails(McpCheckResult.Unreachable, null)
        : fails(
            McpCheckResult.Failed,
            describe(
              (status >= 400 ? `HTTP ${status}. ` : '') + messageOf(error),
              server,
            ),
          );
    } finally {
      await transport.close();
    }
  }

  private async checkCommand(server: McpCommandServer): Promise<McpCheck> {
    const { command, args, env } = server.connection;
    const program = await this.executables.find(command);
    if (!program) return fails(McpCheckResult.CommandNotFound, null);

    const transport = new StdioTransport({
      path: program.path,
      args,
      environment: {
        ...program.environment(),
        ...Object.fromEntries(env.map(({ name, value }) => [name, value])),
      },
    });
    try {
      return works(await listTools(transport, COMMAND_TIMEOUT_MS));
    } catch (error) {
      const details = describe(transport.errors || messageOf(error), server);
      return fails(
        isTimeout(error) ? McpCheckResult.Unreachable : McpCheckResult.Failed,
        details,
      );
    } finally {
      await transport.close();
    }
  }
}

const listTools = async (
  transport: Transport,
  timeoutMs: number,
): Promise<McpToolDto[]> => {
  const client = new Client({ name: 'murr', version: MURR_VERSION });
  const options = { timeout: timeoutMs, maxTotalTimeout: timeoutMs };
  await client.connect(transport, options);
  if (!client.getServerCapabilities()?.tools) return [];

  const tools: McpToolDto[] = [];
  let cursor: string | undefined;
  for (let pages = 0; pages < PAGES_MAX_COUNT; pages++) {
    const page = await client.listTools({ cursor }, options);
    tools.push(
      ...page.tools.map(({ name, description }) => ({
        name,
        description: description ?? null,
      })),
    );
    cursor = page.nextCursor;
    if (!cursor) break;
  }
  return tools;
};

const toResponse = (answer: IncomingMessage): Response => {
  const { statusCode = 502, headers } = answer;
  const hasBody = ![204, 205, 304].includes(statusCode);
  if (!hasBody) answer.resume();
  return new Response(
    hasBody ? (Readable.toWeb(answer) as ReadableStream) : null,
    {
      status: statusCode,
      headers: Object.entries(headers).flatMap(([name, value]) =>
        value === undefined
          ? []
          : [[name, String(value)] satisfies [string, string]],
      ),
    },
  );
};

const works = (tools: McpToolDto[]): McpCheck => ({
  result: McpCheckResult.Works,
  tools,
  details: null,
});

const fails = (result: McpCheckResult, details: string | null): McpCheck => ({
  result,
  tools: [],
  details,
});

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const isTimeout = (error: unknown): boolean =>
  error instanceof SdkError && error.code === SdkErrorCode.RequestTimeout;

/** Ответ сервера пользователь прочитает в Web, а ключи туда попасть не должны. */
const describe = (text: string, server: McpServer): string | null => {
  const hidden = secretsOf(server)
    .toSorted((one, other) => other.length - one.length)
    .filter(Boolean)
    .reduce((result, secret) => result.replaceAll(secret, HIDDEN), text);
  return outputForLog(hidden) || null;
};
