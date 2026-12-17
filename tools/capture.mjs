const { spawn } = await import('node:child_process');
const fs = await import('node:fs/promises');
const CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const url = process.argv[2], out = process.argv[3];
const port = 9400 + Math.floor(Math.random() * 300);
const chrome = spawn(CH, ['--headless=new','--no-sandbox','--disable-gpu','--use-angle=swiftshader',
  '--enable-unsafe-swiftshader','--window-size=1440,810','--hide-scrollbars',
  '--remote-debugging-port=' + port,'--user-data-dir=/tmp/cdp-s-' + port,'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
const send = (m, p = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method: m, params: p })); return new Promise((res, rej) => pending.set(i, { res, rej })); };
try {
  let info = null;
  for (let i = 0; i < 80; i++) {
    try { const l = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json(); const p = l.find((t) => t.type === 'page'); if (p) { info = p; break; } } catch {}
    await sleep(250);
  }
  ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + String((m.params.exceptionDetails.exception || {}).description || '').slice(0, 300));
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url });
  await sleep(7000);
  const r = await send('Runtime.evaluate', {
    expression: 'JSON.stringify({ png: (document.getElementById("png")||{}).textContent||null, meta: (document.getElementById("meta")||{}).textContent||null })',
    returnByValue: true,
  });
  const d = JSON.parse(r.result.value);
  console.log('META:', d.meta);
  if (d.png) { await fs.writeFile(out, Buffer.from(d.png.split(',')[1], 'base64')); console.log('PNG ->', out); }
  else console.log('NO PNG');
  if (logs.length) console.log(logs.join(' | '));
} catch (e) { console.error('FAIL:', e.message); }
finally { try { ws && ws.close(); } catch {}; chrome.kill('SIGKILL'); }
