const { spawn } = await import('node:child_process');
const fs = await import('node:fs/promises');
const CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9640 + Math.floor(Math.random() * 60);
const chrome = spawn(CH, ['--headless=new','--no-sandbox','--disable-gpu','--use-angle=swiftshader',
  '--enable-unsafe-swiftshader','--window-size=1440,810','--hide-scrollbars',
  '--remote-debugging-port=' + port,'--user-data-dir=/tmp/cdp-pk2-' + port,'about:blank'], { stdio: 'ignore' });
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
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + String((m.params.exceptionDetails.exception||{}).description||'').slice(0,250)); };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: 'file://' + process.argv[2] });
  await sleep(7000);
  await ev('document.getElementById("startBtn").click()'); await sleep(700);
  await ev('document.querySelector(".cp-lock").click()'); await sleep(600);
  await ev('document.querySelector("[data-app=\\"food\\"]").click()'); await sleep(700);
  await ev('document.querySelector("[data-act=\\"accept\\"]").click()'); await sleep(700);
  await ev('(function(){ var s=window.__sim, p=window.__shop; s.chassis.setTranslation({x:p.x, y:2.0, z:p.z}, true); s.chassis.setLinvel({x:0,y:0,z:0}, true); s.chassis.setAngvel({x:0,y:0,z:0}, true); })()');
  await sleep(1500);
  // 读出 items 位置，逐个把玩家瞬移过去触发拾取
  for (let round = 0; round < 12; round++) {
    const st = await ev('(function(){ var s=window.__pickup && window.__pickup.state; if(!s) return null; var it=s.items.filter(x=>!x.got)[0]; return it? JSON.stringify({x:it.x,z:it.z,n:it.name,left:s.items.filter(x=>!x.got).length}): "DONE"; })()');
    if (!st || st === 'DONE') { console.log('all picked at round', round); break; }
    const o = JSON.parse(st);
    await ev('(function(){ var s=window.__pickup.state; s.px=' + o.x + '; s.pz=' + o.z + '; s.vx=0; s.vz=0; })()');
    await sleep(220);
  }
  await sleep(900);
  console.log('pickup result:', await ev('JSON.stringify({got: window.__pickup.state.got, total: window.__pickup.state.total, result: window.__pickup.state.result, isOpen: window.__pickup.isOpen, phase: window.__phone.currentOrder && window.__phone.currentOrder.phase, count: window.__sim.info().count})'));
  await shot('pickup-2');
  if (logs.length) console.log(logs.slice(0,4).join(' | '));
} catch (e) { console.error('FAIL', e.message); }
finally { try { ws && ws.close(); } catch {}; chrome.kill('SIGKILL'); }
