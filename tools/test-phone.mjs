const { spawn } = await import('node:child_process');
const fs = await import('node:fs/promises');
const CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const url = process.argv[2];
const port = 9600 + Math.floor(Math.random() * 200);
const chrome = spawn(CH, ['--headless=new','--no-sandbox','--disable-gpu','--use-angle=swiftshader',
  '--enable-unsafe-swiftshader','--window-size=1440,900','--hide-scrollbars',
  '--remote-debugging-port=' + port,'--user-data-dir=/tmp/cdp-p-' + port,'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
const send = (m, p = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method: m, params: p })); return new Promise((res, rej) => pending.set(i, { res, rej })); };
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result && r.result.value; };
const shot = async (name) => { const s = await send('Page.captureScreenshot', { format: 'png' }); await fs.writeFile('/tmp/' + name + '.png', Buffer.from(s.data, 'base64')); };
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
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + String((m.params.exceptionDetails.exception || {}).description || '').slice(0, 400));
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url });
  await sleep(7000);
  console.log('1 phone exists:', await ev('!!document.querySelector(".cp-phone")'));
  await ev('document.getElementById("startBtn").click()');
  await sleep(900);
  console.log('2 guide on:', await ev('document.querySelector(".cp-guide").classList.contains("on")'));
  await shot('p1-guide');
  // 走完引导：解锁 → 打开外卖 → 接单 → 地图
  await ev('document.querySelector(".cp-lock").click()'); await sleep(400);
  await ev('document.querySelector("[data-app=\\"food\\"]").click()'); await sleep(500);
  await shot('p2-food');
  console.log('3 offer rendered:', await ev('!!document.querySelector(".cp-offer")'));
  await ev('document.querySelector("[data-act=\\"accept\\"]") && document.querySelector("[data-act=\\"accept\\"]").click()');
  await sleep(600);
  await shot('p3-map');
  console.log('4 map canvas:', await ev('!!document.querySelector("#cpMap")'));
  console.log('5 current screen has order:', await ev('!!document.querySelector(".cp-cur")'));
  await ev('document.getElementById("cpSkip") && document.getElementById("cpSkip").click()');
  await sleep(400);
  await shot('p4-ready');
  // 等报价自动出现（主循环 4.5 秒生成一次）
  await sleep(6000);
  await ev('document.querySelector("[data-app=\\"food\\"]") && document.querySelector("[data-app=\\"food\\"]").click()');
  await sleep(700);
  console.log('6 offer after wait:', await ev('!!document.querySelector(".cp-offer")'));
  console.log('6b body html len:', await ev('(document.getElementById("cpFoodBody")||{}).innerHTML.length'));
  await ev('document.querySelector("[data-act=\\"accept\\"]") && document.querySelector("[data-act=\\"accept\\"]").click()');
  await sleep(1200);
  console.log('7 order card:', await ev('!!document.querySelector(".cp-cur")'));
  console.log('7b body html:', await ev('((document.getElementById("cpFoodBody")||{}).innerHTML||"").slice(0,300)'));
  await shot('p6-order');
  if (logs.length) console.log(logs.join(' | '));
  else console.log('no exceptions');
} catch (e) { console.error('FAIL:', e.message); }
finally { try { ws && ws.close(); } catch {}; chrome.kill('SIGKILL'); }