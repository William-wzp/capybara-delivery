const { spawn } = await import('node:child_process');
const CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9900 + Math.floor(Math.random() * 60);
const chrome = spawn(CH, ['--headless=new','--no-sandbox','--disable-gpu','--use-angle=swiftshader',
  '--enable-unsafe-swiftshader','--window-size=1440,900','--remote-debugging-port=' + port,'--user-data-dir=/tmp/cdp-dbg3-' + port,'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map();
const send = (m, p = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method: m, params: p })); return new Promise((res, rej) => pending.set(i, { res, rej })); };
const ev = async (e) => { const r = await send('Runtime.evaluate', { expression: e, returnByValue: true }); return r.result && r.result.value; };
try {
  let info = null;
  for (let i = 0; i < 80; i++) { try { const l = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json(); const p = l.find((t) => t.type === 'page'); if (p) { info = p; break; } } catch {} await sleep(250); }
  ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: process.argv[2] });
  await sleep(7000);
  await ev('document.getElementById("startBtn").click()'); await sleep(600);
  await ev('document.getElementById("cpSkip").click()'); await sleep(200);
  await ev('document.querySelector("[data-act=\\"accept\\"]").click()'); await sleep(300);
  await ev('(function(){var s=window.__sim;var p=window.__shop;s.chassis.setTranslation({x:p.x,y:0.9,z:p.z},true);s.chassis.setLinvel({x:0,y:0,z:0},true);return 1})()');
  for (let i = 0; i < 5; i++) {
    await sleep(500);
    console.log(i, await ev('JSON.stringify({pos: window.__sim.info().pos, speed: +window.__sim.info().speed.toFixed(2), phase: window.__phone.currentOrder && window.__phone.currentOrder.phase})'));
  }
} catch (e) { console.error(e.message); } finally { try { ws && ws.close(); } catch {}; chrome.kill('SIGKILL'); }
