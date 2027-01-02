// Поддельные API Anthropic и OpenAI: просят вызвать MCP-инструмент, потом повторяют его ответ.
import { json, listen, readBody } from './lib.mjs';

const TOOL = 'secret_word';
const sse = (response, events) => {
  response.writeHead(200, { 'content-type': 'text/event-stream' });
  for (const event of events)
    response.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
  response.end();
};
let counter = 0;

const claude = (response, { model, messages, tools = [] }) => {
  const last = messages.at(-1);
  const result =
    Array.isArray(last.content) &&
    last.content.find(({ type }) => type === 'tool_result');
  const tool = tools.find(({ name }) => name.endsWith(TOOL));
  const block = result
    ? { type: 'text', text: `ANSWER ${JSON.stringify(result.content)}` }
    : tool
      ? {
          type: 'tool_use',
          id: `toolu_${++counter}`,
          name: tool.name,
          input: {},
        }
      : { type: 'text', text: `NO TOOL among ${tools.length}` };
  const isText = block.type === 'text';
  sse(response, [
    {
      type: 'message_start',
      message: {
        id: `msg_${++counter}`,
        type: 'message',
        role: 'assistant',
        model,
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 },
      },
    },
    {
      type: 'content_block_start',
      index: 0,
      content_block: isText ? { type: 'text', text: '' } : block,
    },
    {
      type: 'content_block_delta',
      index: 0,
      delta: isText
        ? { type: 'text_delta', text: block.text }
        : { type: 'input_json_delta', partial_json: '{}' },
    },
    { type: 'content_block_stop', index: 0 },
    {
      type: 'message_delta',
      delta: {
        stop_reason: isText ? 'end_turn' : 'tool_use',
        stop_sequence: null,
      },
      usage: { output_tokens: 1 },
    },
    { type: 'message_stop' },
  ]);
};

const findTool = (tools, namespace) => {
  for (const tool of tools ?? []) {
    if (tool.type === 'namespace') {
      const found = findTool(tool.tools, tool.name);
      if (found) return found;
    } else if (tool.name?.endsWith(TOOL))
      return { name: tool.name, ...(namespace && { namespace }) };
  }
};
const codex = (response, { input, tools }, seen) => {
  const last = input.at(-1);
  const tool = findTool(tools);
  seen.codexTools = (tools ?? []).map(({ type, name }) => name ?? type);
  const id = ++counter;
  const text =
    last.type === 'function_call_output'
      ? `ANSWER ${JSON.stringify(last.output)}`
      : tool
        ? null
        : `NO TOOL among ${seen.codexTools}`;
  const item = text
    ? {
        type: 'message',
        role: 'assistant',
        id: `msg_${id}`,
        content: [{ type: 'output_text', text }],
      }
    : {
        type: 'function_call',
        id: `fc_${id}`,
        call_id: `call_${id}`,
        arguments: '{}',
        ...tool,
      };
  sse(response, [
    { type: 'response.created', response: { id: `resp_${id}` } },
    { type: 'response.output_item.done', output_index: 0, item },
    {
      type: 'response.completed',
      response: {
        id: `resp_${id}`,
        usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 },
      },
    },
  ]);
};

export const startFakeApi = async () => {
  const seen = { paths: new Set() };
  const { server, port } = await listen(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://api');
    seen.paths.add(`${request.method} ${pathname}`);
    const body =
      request.method === 'POST'
        ? JSON.parse((await readBody(request)).toString() || '{}')
        : {};
    if (pathname === '/v1/messages') return claude(response, body);
    if (pathname === '/v1/responses') return codex(response, body, seen);
    if (pathname === '/v1/messages/count_tokens')
      return json(response, 200, { input_tokens: 1 });
    return json(response, 404, {});
  });
  return {
    origin: `http://127.0.0.1:${port}`,
    seen,
    close: () => server.close(),
  };
};
