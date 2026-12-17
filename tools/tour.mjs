const { spawn } = await import('node:child_process');
const fs = await import('node:fs/promises');
const CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9900 + Math.floor(Math.random() * 100);
const chrome = spawn(CH, ['--headless=new','--no-sandbox','--disable-gpu','--use-angle=swiftshader',
  '--enable-unsafe-swiftshader','--window-size=1440,810','--hide-scrollbars',
  '--remote-debugging-port=' + port,'--user-data-dir=/tmp/cdp-tour-' + port,'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
const send = (m, p = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method: m, params: p })); return new Promise((res, rej) => pending.set(i, { res, rej })); };
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.value;
const shot = async (name) => { const s = await send('Page.captureScreenshot', { format: 'png' }); await fs.writeFile('/tmp/' + name + '.png', Buffer.from(s.data, 'base64')); console.log('shot', name); };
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
  await sleep(900);
  // step 1: 点锁屏
  await ev('document.querySelector(".cp-lock").click()');
  await sleep(800);
  await shot('tour-1-home');
  // step 2: 打开外卖
  await ev('document.querySelector("[data-app=\\"food\\"]").click()');
  await sleep(900);
  await shot('tour-2-food');
  // step 3: 接单
  await ev('document.querySelector("[data-act=\\"accept\\"]") && document.querySelector("[data-act=\\"accept\\"]").click()');
  await sleep(900);
  // step 4: 返回
  await ev('document.querySelector(".cp-page.on .bk").click()');
  await sleep(800);
  // step 5: 打开地图
  await ev('document.querySelector("[data-app=\\"map\\"]").click()');
  await sleep(900);
  await shot('tour-3-map');
  console.log('guide state:', await ev('JSON.stringify({guideOn: window.__phone.guideOn, order: !!window.__phone.currentOrder, screen: document.querySelector(".cp-page.on") && document.querySelector(".cp-page.on").className})'));
  if (logs.length) console.log(logs.slice(0,5).join(' | '));
} catch (e) { console.error('FAIL', e.message); }
finally { try { ws && ws.close(); } catch {}; chrome.kill('SIGKILL'); }
