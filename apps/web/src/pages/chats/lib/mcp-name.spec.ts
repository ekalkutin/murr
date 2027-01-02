import { expect, it } from 'vitest';

import { nameOfAddress, nameOfCommand } from './mcp-name';

it.each([
  ['https://mcp.notion.com/mcp', 'notion'],
  ['https://api.githubcopilot.com/mcp/', 'githubcopilot'],
  ['http://localhost:3000/mcp', 'localhost'],
  ['https://mcp.linear.app', 'linear'],
  ['http://192.168.1.5:3000/mcp', ''],
  ['https://', ''],
])('names %s', (address, name) => expect(nameOfAddress(address)).toBe(name));

it.each([
  ['npx -y @modelcontextprotocol/server-filesystem /home', 'filesystem'],
  ['npx -y notion-mcp-server@1.2.3', 'notion'],
  ['uvx mcp-server-git', 'git'],
  ['C:\\tools\\my_server.exe --port 1', 'my-server'],
  ['npx', ''],
])('names %s', (command, name) =>
  expect(nameOfCommand(command.split(' '))).toBe(name),
);
