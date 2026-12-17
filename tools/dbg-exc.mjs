const { spawn } = await import('node:child_process');
const CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9790 + Math.floor(Math.random() * 50);
const chrome = spawn(CH, ['--headless=new','--no-sandbox','--disable-gpu','--use-angle=swiftshader',
  '--enable-unsafe-swiftshader','--remote-debugging-port=' + port,'--user-data-dir=/tmp/cdp-y-' + port,'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws; let id = 0; const pend = new Map();
const send = (m, p = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method: m, params: p })); return new Promise((res, rej) => pend.set(i, { res, rej })); };
try {
  let info = null;
  for (let i = 0; i < 80; i++) {
    try { const l = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json(); const p = l.find((t) => t.type === 'page'); if (p) { info = p; break; } } catch {}
    await sleep(250);
  }
  ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      const desc = String((d.exception && d.exception.description) || d.text || '');
      const lines = desc.split(String.fromCharCode(10)).slice(0, 4).join(' >> ');
      console.log('EXC at line ' + d.lineNumber + ' col ' + d.columnNumber + ' : ' + lines.slice(0, 300));
    }
  };
  await send('Page.enable'); await send('Runtime.enable');
  const target = process.argv[2];
  await send('Page.navigate', { url: target.startsWith('http') ? target : 'file://' + target });
  await sleep(6000);
  await send('Runtime.evaluate', { expression: 'document.getElementById("startBtn").click()' });
  await sleep(9000);
} catch (e) { console.error('E ' + e.message); }
finally { try { ws && ws.close(); } catch {}; chrome.kill('SIGKILL'); }