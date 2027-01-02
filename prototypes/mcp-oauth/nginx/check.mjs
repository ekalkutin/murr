// Что остаётся в журнале настоящего nginx с apps/web/nginx.conf и с поправкой.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { chromium } from 'playwright-core';

const docker = (...args) =>
  execFileSync('docker', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
const current = readFileSync(
  new URL('../../../apps/web/nginx.conf', import.meta.url),
  'utf8',
);
const quiet = `    location = /mcp-callback {
        access_log off;
        try_files /index.html =404;
    }

`;
const noLog = current.replace(
  '    location /assets/ {',
  `${quiet}    location /assets/ {`,
);
const noLogNoReferrer = noLog.replace(
  '    add_header Cache-Control',
  '    add_header Referrer-Policy no-referrer always;\n    add_header Cache-Control',
);

const check = async (title, config) => {
  const folder = mkdtempSync(`${tmpdir()}/murr-nginx-`);
  mkdirSync(`${folder}/html`);
  writeFileSync(`${folder}/default.conf`, config);
  writeFileSync(`${folder}/html/app.js`, "history.replaceState(null, '', '/')");
  writeFileSync(
    `${folder}/html/index.html`,
    '<!doctype html><script src="/app.js"></script>ok',
  );
  execFileSync('chmod', ['-R', 'a+rX', folder]);
  const id = docker(
    'run',
    '-d',
    '--rm',
    '-p',
    '127.0.0.1::80',
    '-v',
    `${folder}/default.conf:/etc/nginx/conf.d/default.conf:ro`,
    '-v',
    `${folder}/html:/usr/share/nginx/html:ro`,
    'nginx:alpine',
  ).trim();
  const browser = await chromium.launch();
  try {
    const address = docker('port', id, '80').trim();
    for (let i = 0; i < 50; i++)
      if (
        await fetch(`http://${address}/`).then(
          () => true,
          () => false,
        )
      )
        break;
      else await new Promise((r) => setTimeout(r, 100));
    const page = await browser.newPage();
    const response = await page.goto(
      `http://${address}/mcp-callback?code=SECRET&state=s`,
    );
    const lines = execFileSync('sh', ['-c', `docker logs ${id} 2>&1`], {
      encoding: 'utf8',
    })
      .split('\n')
      .filter((line) => line.includes('SECRET'));
    console.log(
      `${title}: HTTP ${response.status()}, CSP ${response.headers()['content-security-policy'] ? 'на месте' : 'ПРОПАЛ'}, строк с кодом ${lines.length}`,
    );
    lines.forEach((line) =>
      console.log('   ', line.slice(line.indexOf('"')).slice(0, 150)),
    );
  } finally {
    await browser.close();
    docker('kill', id);
  }
};
await Promise.all([
  check('как сейчас', current),
  check('без журнала', noLog),
  check('без журнала и Referer', noLogNoReferrer),
]);
