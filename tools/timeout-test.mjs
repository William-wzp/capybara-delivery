const { spawn } = await import('node:child_process');
const CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9860 + Math.floor(Math.random() * 40);
const chrome = spawn(CH, ['--headless=new','--no-sandbox','--disable-gpu','--use-angle=swiftshader',
  '--enable-unsafe-swiftshader','--window-size=1280,720','--hide-scrollbars',
  '--remote-debugging-port=' + port,'--user-data-dir=/tmp/cdp-to-' + port,'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let ws, id = 0; const pending = new Map();
const send = (m, p = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method: m, params: p })); return new Promise((res, rej) => pending.set(i, { res, rej })); };
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.value;
try {
  let info = null;
  for (let i = 0; i < 80; i++) { try { const l = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json(); const p = l.find(t => t.type === 'page'); if (p) { info = p; break; } } catch {} await sleep(250); }
  ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: 'file://' + process.argv[2] });
  await sleep(7000);
  await ev('document.getElementById("startBtn").click()'); await sleep(600);
  await ev('document.querySelector(".cp-lock").click()'); await sleep(400);
  await ev('document.querySelector("[data-app=\\"food\\"]").click()'); await sleep(450);
  await ev('document.querySelector("[data-act=\\"accept\\"]").click()'); await sleep(450);
  await ev('(function(){ var s=window.__sim, p=window.__shop; s.chassis.setTranslation({x:p.x, y:2.0, z:p.z}, true); s.chassis.setLinvel({x:0,y:0,z:0}, true); })()');
  await sleep(1500);
  console.log('opened', await ev('window.__pickup.isOpen'));
  await ev('(function(){ window.__pickup.state.t = 44.99; })()');
  await sleep(900);
  await ev('(function(){ window.__pickup.update(0.5); })()');
  await sleep(2200);
  console.log('after timeout:', await ev('JSON.stringify({isOpen: window.__pickup.isOpen, order: !!window.__phone.currentOrder, simOrder: !!window.__sim.info().order})'));
} catch (e) { console.error('FAIL', e.message); }
finally { try { ws && ws.close(); } catch {}; chrome.kill('SIGKILL'); }
