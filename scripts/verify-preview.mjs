/**
 * 拾址预览主链路验证（Chrome CDP，无第三方依赖）。
 * 跑通：采集 4 页（3 个 JSON-LD Place + 1 个 OpenGraph 商户）→ 去重入库
 *      → 全选 → 导出视图 → 导出 .jsonld/.csv/.md。
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const root = process.cwd();
const PORT = 9910 + (Date.now() % 400);
const TYPES = {
  '.html': 'text/html;charset=utf-8', '.js': 'text/javascript;charset=utf-8',
  '.css': 'text/css;charset=utf-8', '.png': 'image/png', '.json': 'application/json',
};
const server = createServer(async (req, res) => {
  const p = decodeURIComponent((req.url || '/').split('?')[0]);
  try {
    const buf = await readFile(path.join(root, p));
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
    res.end(buf);
  } catch { res.writeHead(404); res.end('not found'); }
});
await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));

const child = spawn(CHROME, [
  '--headless=new', '--disable-gpu', `--remote-debugging-port=${PORT + 1}`,
  `--user-data-dir=${path.join(root, '..', '.shots', `profile-places-${PORT}`)}`,
  '--no-first-run', '--no-default-browser-check', '--window-size=1280,900', 'about:blank',
], { stdio: 'ignore' });

let browser;
try {
  let version;
  for (let i = 0; i < 80; i++) {
    try { version = await (await fetch(`http://127.0.0.1:${PORT + 1}/json/version`)).json(); break; } catch { await sleep(200); }
  }
  const target = await (await fetch(`http://127.0.0.1:${PORT + 1}/json/new?about:blank`, { method: 'PUT' })).json();
  const page = await connect(target.webSocketDebuggerUrl);
  await page.send('Runtime.enable');
  await page.send('Page.enable');
  await page.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/preview/index.html?lang=zh&ads=0` });
  await sleep(600);

  const evaluate = async (expression) => {
    const r = await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
  };
  const waitFor = async (expression, label, tries = 150) => {
    for (let i = 0; i < tries; i++) { if (await evaluate(expression)) return; await sleep(100); }
    throw new Error(`timeout: ${label}`);
  };

  await waitFor(`!!document.body && document.body.dataset.ready === '1'`, 'seed capture');
  const count = await evaluate(`document.querySelectorAll('.job-row').length`);
  await evaluate(`document.querySelector('[data-act="select-all"]').click()`);
  await waitFor(`!!document.querySelector('[data-act="export"]:not([disabled])')`, 'export enabled');
  await evaluate(`document.querySelector('[data-act="export"]').click()`);
  await waitFor(`!!document.querySelector('.export-preview')`, 'export preview');
  const previewText = await evaluate(`document.querySelector('.export-preview').innerText`);

  await evaluate(`document.querySelector('[data-act="copy"]').click()`);
  await sleep(200);
  await evaluate(`document.querySelector('[data-act="download-jsonld"]').click()`);
  await evaluate(`document.querySelector('[data-act="download-csv"]').click()`);
  await evaluate(`document.querySelector('[data-act="download-md"]').click()`);
  await sleep(400);
  const downloads = await evaluate(`window.__PREVIEW_DOWNLOADS__.map(d => d.filename)`);

  const checks = {
    capturedFour: count === 4,
    cafe: previewText.includes('Blue Bottle Coffee'),
    restaurant: previewText.includes('Noma'),
    chinesePlace: previewText.includes('本地书店'),
    ogPlace: previewText.includes('Central Library'),
    address: previewText.includes('1 Ferry Building'),
    phone: previewText.includes('+1 617 555 0100'),
    exportJsonld: downloads.some((f) => f.endsWith('.jsonld')),
    exportCsv: downloads.some((f) => f.endsWith('.csv')),
    exportMd: downloads.some((f) => f.endsWith('.md')),
  };
  const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k);
  console.log(JSON.stringify({ count, downloads, checks, failed, result: failed.length ? 'FAIL' : 'PASS' }, null, 2));
  browser = await connect(version.webSocketDebuggerUrl);
  await browser.send('Browser.close').catch(() => {});
  if (failed.length) process.exitCode = 1;
} finally { child.kill(); server.close(); }

function connect(url) {
  return new Promise((resolve) => {
    const ws = new WebSocket(url);
    const pending = new Map(); let seq = 0;
    ws.onopen = () => resolve({
      send(method, params = {}) {
        const id = ++seq; ws.send(JSON.stringify({ id, method, params }));
        return new Promise((res, rej) => pending.set(id, { res, rej }));
      },
    });
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id); pending.delete(msg.id);
        if (msg.error) p.rej(new Error(JSON.stringify(msg.error))); else p.res(msg.result);
      }
    };
  });
}
