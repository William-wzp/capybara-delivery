// 用 Chrome DevTools Protocol 稳定地截图 + 收集控制台
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const { spawn } = await import('node:child_process');
const fs = await import('node:fs/promises');

const target = process.argv[2];
const outPng = process.argv[3];
const waitMs = +(process.argv[4] || 8000);
const port = 9333 + Math.floor(Math.random() * 200);

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--window-size=1440,810', '--hide-scrollbars',
  '--remote-debugging-port=' + port,
  '--user-data-dir=/tmp/chrome-cdp-' + port,
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0;
const pending = new Map();
const logs = [];

function send(method, params = {}) {
  const mid = ++id;
  ws.send(JSON.stringify({ id: mid, method, params }));
  return new Promise((resolve, reject) => pending.set(mid, { resolve, reject }));
}

try {
  // 等 CDP 起来
  let info = null;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch('http://127.0.0.1:' + port + '/json/list');
      const list = await r.json();
      const page = list.find((t) => t.type === 'page');
      if (page && page.webSocketDebuggerUrl) { info = page; break; }
    } catch {}
    await sleep(250);
  }
  if (!info) throw new Error('CDP 未就绪');

  ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id); pending.delete(msg.id);
      msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
    } else if (msg.method === 'Runtime.consoleAPICalled') {
      logs.push(msg.params.args.map((a) => a.value ?? a.description ?? a.type).join(' '));
    } else if (msg.method === 'Runtime.exceptionThrown') {
      logs.push('EXCEPTION ' + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
    }
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.navigate', { url: target });
  await sleep(waitMs);

  const res = await send('Runtime.evaluate', {
    expression: 'JSON.stringify({ png: document.getElementById("png")?.textContent || null, meta: document.getElementById("meta")?.textContent || null, err: document.getElementById("err")?.textContent || null })',
    returnByValue: true,
  });
  const data = JSON.parse(res.result.value);
  console.log('META:', data.meta);
  if (data.err) console.log('ERR:', String(data.err).slice(0, 500));
  if (data.png) {
    const raw = Buffer.from(data.png.split(',')[1], 'base64');
    await fs.writeFile(outPng, raw);
    console.log('PNG bytes:', raw.length, '->', outPng);
  } else {
    console.log('NO PNG');
  }
  const useful = logs.filter((l) => !/PCFSoft|GL Driver|Deprecat/i.test(l));
  if (useful.length) console.log('CONSOLE:', useful.slice(0, 8).join(' | '));
} catch (e) {
  console.error('FAIL:', e.message);
} finally {
  try { ws && ws.close(); } catch {}
  chrome.kill('SIGKILL');
}
