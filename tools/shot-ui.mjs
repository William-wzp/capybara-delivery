const { spawn } = await import('node:child_process');
const fs = await import('node:fs/promises');
const CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9800 + Math.floor(Math.random() * 100);
const chrome = spawn(CH, ['--headless=new','--no-sandbox','--disable-gpu','--use-angle=swiftshader',
  '--enable-unsafe-swiftshader','--window-size=1440,900','--hide-scrollbars',
  '--remote-debugging-port=' + port,'--user-data-dir=/tmp/cdp-u-' + port,'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
const send = (m, p = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method: m, params: p })); return new Promise((res, rej) => pending.set(i, { res, rej })); };
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }); return r.result && r.result.value; };
const shot = async (name) => { const s = await send('Page.captureScreenshot', { format: 'png' }); await fs.writeFile('/tmp/' + name + '.png', Buffer.from(s.data, 'base64')); };
try {
  let info = null;
  for (let i = 0; i < 80; i++) {
    try { const l = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json(); const p = l.find((t) => t.type === 'page'); if (p) { info = p; break; } } catch {}
    await sleep(250);
  }
  ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (e) => { const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + String((m.params.exceptionDetails.exception || {}).description || '').slice(0, 300));
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: process.argv[2] });
  await sleep(7000);
  await ev('document.getElementById("startBtn").click()');
  await sleep(900);
  await sleep(1200);
  // 把引导关掉，直接看主屏
  await ev('document.getElementById("cpSkip").click()');
  await sleep(300);
  await ev('document.querySelector(".cp-lock").click()');
  await sleep(700);
  await shot('u1-home');
  await ev('document.querySelector("[data-app=\\"map\\"]").click()');
  await sleep(700);
  await shot('u2-map');
  await ev('document.querySelector("[data-app=\\"music\\"]").click()');
  await sleep(700);
  await shot('u3-music');
  await ev('document.querySelector("[data-app=\\"set\\"]").click()');
  await sleep(600);
  await shot('u4-set');
  console.log('done', logs.length ? logs.join(' | ') : 'no exc');
} catch (e) { console.error('FAIL', e.message); }
finally { try { ws && ws.close(); } catch {}; chrome.kill('SIGKILL'); }
