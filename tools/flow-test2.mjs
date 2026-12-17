const { spawn } = await import('node:child_process');
const fs = await import('node:fs/promises');
const CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9800 + Math.floor(Math.random() * 40);
const chrome = spawn(CH, ['--headless=new','--no-sandbox','--disable-gpu','--use-angle=swiftshader',
  '--enable-unsafe-swiftshader','--window-size=1440,810','--hide-scrollbars',
  '--remote-debugging-port=' + port,'--user-data-dir=/tmp/cdp-flow2-' + port,'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
const send = (m, p = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method: m, params: p })); return new Promise((res, rej) => pending.set(i, { res, rej })); };
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.value;
try {
  let info = null;
  for (let i = 0; i < 80; i++) { try { const l = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json(); const p = l.find(t => t.type === 'page'); if (p) { info = p; break; } } catch {} await sleep(250); }
  ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + String((m.params.exceptionDetails.exception||{}).description||'').slice(0,250)); };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: 'file://' + process.argv[2] });
  await sleep(7000);
  await ev('document.getElementById("startBtn").click()'); await sleep(700);
  await ev('document.querySelector(".cp-lock").click()'); await sleep(400);
  await ev('document.querySelector("[data-app=\\"food\\"]").click()'); await sleep(500);
  await ev('document.querySelector("[data-act=\\"accept\\"]").click()'); await sleep(500);
  // 传送到小卖部 → 打开取货小游戏
  await ev('(function(){ var s=window.__sim, p=window.__shop; s.chassis.setTranslation({x:p.x, y:2.0, z:p.z}, true); s.chassis.setLinvel({x:0,y:0,z:0}, true); s.chassis.setAngvel({x:0,y:0,z:0}, true); })()');
  await sleep(1600);
  console.log('step1 pickup isOpen:', await ev('window.__pickup.isOpen'));
  // 模拟拿齐：直接改状态 → 触发 finish('done')
  await ev('(function(){ var s=window.__pickup.state; s.items.forEach(function(it){ it.got = true; }); s.got = s.total; })()');
  await sleep(400);
  await ev('(function(){ var p = window.__pickup; /* 让 update 检测到拿齐 */ })()');
  await sleep(1400);
  console.log('step2 after done:', await ev('JSON.stringify({isOpen: window.__pickup.isOpen, phase: window.__phone.currentOrder && window.__phone.currentOrder.phase, count: window.__sim.info().count})'));
  // 传送到目的地
  await ev('(function(){ var s=window.__sim, o=s.info().order; var t=s.chassis; var d=o.dest; t.setTranslation({x:d.x, y:0.9, z:d.z}, true); t.setLinvel({x:0,y:0,z:0}, true); t.setAngvel({x:0,y:0,z:0}, true); })()');
  await sleep(2000);
  console.log('step3 delivered:', await ev('JSON.stringify({hasOrder: !!window.__phone.currentOrder, simOrder: !!window.__sim.info().order, score: window.__sim.info().score, delivered: window.__sim.info().delivered, modal: document.getElementById("resultModal").style.display})'));
  if (logs.length) console.log(logs.slice(0,4).join(' | '));
} catch (e) { console.error('FAIL', e.message); }
finally { try { ws && ws.close(); } catch {}; chrome.kill('SIGKILL'); }
