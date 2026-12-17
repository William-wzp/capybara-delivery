const { spawn } = await import('node:child_process');
const fs = await import('node:fs/promises');
const CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9950 + Math.floor(Math.random() * 40);
const chrome = spawn(CH, ['--headless=new','--no-sandbox','--disable-gpu','--use-angle=swiftshader',
  '--enable-unsafe-swiftshader','--window-size=1440,810','--hide-scrollbars',
  '--remote-debugging-port=' + port,'--user-data-dir=/tmp/cdp-flow-' + port,'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
const send = (m, p = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method: m, params: p })); return new Promise((res, rej) => pending.set(i, { res, rej })); };
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.value;
const shot = async (name) => { const s = await send('Page.captureScreenshot', { format: 'png' }); await fs.writeFile('/tmp/' + name + '.png', Buffer.from(s.data, 'base64')); };
try {
  let info = null;
  for (let i = 0; i < 80; i++) { try { const l = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json(); const p = l.find(t => t.type === 'page'); if (p) { info = p; break; } } catch {} await sleep(250); }
  ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + String((m.params.exceptionDetails.exception||{}).description||'').slice(0,200)); };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: 'file://' + process.argv[2] });
  await sleep(7000);
  await ev('document.getElementById("startBtn").click()');
  await sleep(800);
  // 走引导：锁屏 → 外卖 → 接单 → 返回 → 地图
  await ev('document.querySelector(".cp-lock").click()'); await sleep(700);
  await ev('document.querySelector("[data-app=\\"food\\"]").click()'); await sleep(800);
  await ev('document.querySelector("[data-act=\\"accept\\"]").click()'); await sleep(900);
  console.log('after accept:', await ev('JSON.stringify({ order: window.__sim.info().order && window.__sim.info().order.dest.name, total: window.__sim.info().total, count: window.__sim.info().count, phase: window.__phone.currentOrder && window.__phone.currentOrder.phase })'));
  await ev('document.querySelector(".cp-page.on .bk").click()'); await sleep(800);
  await ev('document.querySelector("[data-app=\\"map\\"]").click()'); await sleep(900);
  await shot('flow-map-pickup');
  // 传送到小卖部
  await ev('(function(){ var s=window.__sim, p=window.__shop; var t=s.chassis; t.setTranslation({x:p.x, y:14, z:p.z}, true); t.setLinvel({x:0,y:0,z:0}, true); t.setAngvel({x:0,y:0,z:0}, true); })()');
  await sleep(2500);
  console.log('after reach shop:', await ev('JSON.stringify({ phase: window.__phone.currentOrder && window.__phone.currentOrder.phase, count: window.__sim.info().count, total: window.__sim.info().total })'));
  await shot('flow-picked');
  // 传送到目的地
  await ev('(function(){ var s=window.__sim, d=window.__sim.info().order.dest; var t=s.chassis; t.setTranslation({x:d.x, y:(window.__sim.info().pos.y), z:d.z}, true); t.setLinvel({x:0,y:0,z:0}, true); t.setAngvel({x:0,y:0,z:0}, true); })()');
  await sleep(2500);
  console.log('after reach dest:', await ev('JSON.stringify({ hasOrder: !!window.__phone.currentOrder, simOrder: !!window.__sim.info().order, score: window.__sim.info().score, delivered: window.__sim.info().delivered })'));
  await shot('flow-delivered');
  if (logs.length) console.log(logs.slice(0,5).join(' | '));
} catch (e) { console.error('FAIL', e.message); }
finally { try { ws && ws.close(); } catch {}; chrome.kill('SIGKILL'); }
