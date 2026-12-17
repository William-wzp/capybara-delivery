const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const { spawn } = await import('node:child_process');
const fs = await import('node:fs/promises');
const url = process.argv[2], outPng = process.argv[3];
const port = 9500 + Math.floor(Math.random() * 300);
const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1440,810',
  '--hide-scrollbars', '--remote-debugging-port=' + port,
  '--user-data-dir=/tmp/cdp-' + port, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
const send = (method, params = {}) => { const mid = ++id; ws.send(JSON.stringify({ id: mid, method, params })); return new Promise((res, rej) => pending.set(mid, { res, rej })); };
try {
  let info = null;
  for (let i = 0; i < 80; i++) {
    try { const l = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json(); const p = l.find(t => t.type === 'page'); if (p) { info = p; break; } } catch {}
    await sleep(250);
  }
  ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (m.params.exceptionDetails.exception?.description || '').slice(0, 200));
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url });
  await sleep(6000);
  // 点击开始
  await send('Runtime.evaluate', { expression: 'document.getElementById("startBtn").click()' });
  await sleep(400);
  // 按住 W 约 3.5 秒
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87 });
  await sleep(2200);
  await send('Runtime.evaluate', { expression: 'window.__sim && window.__sim.info && 0' });
  await sleep(1600);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87 });
  await sleep(300);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  await fs.writeFile(outPng, Buffer.from(shot.data, 'base64'));
  const st = await send('Runtime.evaluate', { expression: 'JSON.stringify(window.__sim ? window.__sim.info() : null)', returnByValue: true });
  console.log('STATE:', String(st.result.value).slice(0, 260));
  console.log('PNG:', outPng);
  if (logs.length) console.log('LOGS:', logs.slice(0, 5).join(' | '));
} catch (e) { console.error('FAIL:', e.message); }
finally { try { ws && ws.close(); } catch {}; chrome.kill('SIGKILL'); }
