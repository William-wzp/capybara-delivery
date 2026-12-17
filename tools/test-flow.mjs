const { spawn } = await import('node:child_process');
const CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9890 + Math.floor(Math.random() * 60);
const chrome = spawn(CH, ['--headless=new','--no-sandbox','--disable-gpu','--use-angle=swiftshader',
  '--enable-unsafe-swiftshader','--window-size=1440,900','--hide-scrollbars',
  '--remote-debugging-port=' + port,'--user-data-dir=/tmp/cdp-flow2-' + port,'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
const send = (m, p = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method: m, params: p })); return new Promise((res, rej) => pending.set(i, { res, rej })); };
const ev = async (e) => { const r = await send('Runtime.evaluate', { expression: e, returnByValue: true }); return r.result && r.result.value; };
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
    else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + String((m.params.exceptionDetails.exception || {}).description || '').slice(0, 240));
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: process.argv[2] });
  await sleep(7000);
  await ev('document.getElementById("startBtn").click()');
  await sleep(600);
  await ev('document.getElementById("cpSkip").click()');
  await sleep(300);
  await ev('document.querySelector("[data-act=\\"accept\\"]").click()');
  await sleep(400);
  const st = JSON.parse(await ev('JSON.stringify({shop: window.__shop, order: window.__phone.currentOrder})'));
  console.log('shop:', JSON.stringify(st.shop));
  console.log('order phase:', st.order && st.order.phase, 'dest:', st.order && JSON.stringify(st.order.dest));
  // 传送到小卖部
  await ev('(function(){var s=window.__sim;var p=window.__shop;s.chassis.setTranslation({x:p.x,y:0.9,z:p.z},true);s.chassis.setLinvel({x:0,y:0,z:0},true);return 1})()');
  await sleep(1800);
  console.log('after shop:', await ev('JSON.stringify({head:document.querySelector(".cp-cur .h")?document.querySelector(".cp-cur .h").innerText:null, toast:document.getElementById("toastBig").textContent})'));
  const o2 = JSON.parse(await ev('JSON.stringify(window.__phone.currentOrder)'));
  console.log('phase now:', o2 && o2.phase);
  // 传送到目的地
  await ev('(function(){var s=window.__sim;var p=window.__phone.currentOrder.dest;s.chassis.setTranslation({x:p.x,y:0.9,z:p.z},true);s.chassis.setLinvel({x:0,y:0,z:0},true);return 1})()');
  await sleep(1800);
  console.log('after dest:', await ev('JSON.stringify({order: !!window.__phone.currentOrder, toast:document.getElementById("toastBig").textContent, sub:document.getElementById("toastSub").textContent})'));
  console.log('logs:', logs.length ? logs.join(' | ') : 'none');
} catch (e) { console.error('FAIL', e.message); }
finally { try { ws && ws.close(); } catch {}; chrome.kill('SIGKILL'); }
