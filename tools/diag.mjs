const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const { spawn } = await import('node:child_process');
const url = process.argv[2];
const port = 9700 + Math.floor(Math.random() * 200);
const chrome = spawn(CHROME, ['--headless=new','--no-sandbox','--disable-gpu',
  '--use-angle=swiftshader','--enable-unsafe-swiftshader','--window-size=1280,800',
  '--remote-debugging-port=' + port, '--user-data-dir=/tmp/cdp-' + port, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
const send = (m, p = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method: m, params: p })); return new Promise((res, rej) => pending.set(i, { res, rej })); };
const evaluate = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  return r.result.value;
};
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
    else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC: ' + String(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 160));
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') logs.push('ERR: ' + m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 160));
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url });
  await sleep(7000);
  const before = await evaluate('JSON.stringify({ hasStartBtn: !!document.getElementById("startBtn"), introHidden: !!(document.getElementById("intro") && document.getElementById("intro").classList.contains("hide")), canvas: document.querySelectorAll("canvas").length, text: document.body.innerText.slice(0,100) })');
  console.log('BEFORE:', before);
  const clk = await evaluate('(function(){ var b=document.getElementById("startBtn"); if(!b) return "NO_BUTTON"; b.click(); return "CLICKED"; })()');
  console.log('CLICK:', clk);
  await sleep(900);
  const after = await evaluate('JSON.stringify({ introHidden: !!(document.getElementById("intro") && document.getElementById("intro").classList.contains("hide")), sim: !!window.__sim, speed: window.__sim ? +window.__sim.info().speedKmh.toFixed(1) : null })');
  console.log('AFTER:', after);
  if (logs.length) console.log('LOGS:', logs.slice(0, 4).join(' | '));
} catch (e) { console.error('FAIL:', e.message); }
finally { try { ws && ws.close(); } catch {}; chrome.kill('SIGKILL'); }
