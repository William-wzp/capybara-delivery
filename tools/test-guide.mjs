const { spawn } = await import('node:child_process');
const CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9850 + Math.floor(Math.random() * 100);
const chrome = spawn(CH, ['--headless=new','--no-sandbox','--disable-gpu','--use-angle=swiftshader',
  '--enable-unsafe-swiftshader','--window-size=1440,900','--hide-scrollbars',
  '--remote-debugging-port=' + port,'--user-data-dir=/tmp/cdp-rm-' + port,'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const logs = [];
const send = (m, p = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method: m, params: p })); return new Promise((res, rej) => pending.set(i, { res, rej })); };
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }); return r.result && r.result.value; };
const click = async (x, y) => {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
};
const ringCenter = async () => {
  const v = await ev('(function(){var r=document.getElementById("cpRing").getBoundingClientRect();return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height});})()');
  return JSON.parse(v);
};
const guideState = async () => ev('JSON.stringify({on:document.querySelector(".cp-guide").classList.contains("on"),count:document.getElementById("cpGuideCount").textContent,screen:(document.querySelector(".cp-page.on")||{}).className||""})');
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
    else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + String((m.params.exceptionDetails.exception || {}).description || '').slice(0, 200));
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.navigate', { url: process.argv[2] });
  await sleep(7000);
  // 真实点击"开始送外卖"
  const b = JSON.parse(await ev('(function(){var r=document.getElementById("startBtn").getBoundingClientRect();return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height/2});})()'));
  await click(b.x, b.y);
  await sleep(900);
  console.log('after start:', await guideState());
  for (let k = 0; k < 6; k++) {
    const c = await ringCenter();
    console.log('step ' + k + ' ring center', Math.round(c.x), Math.round(c.y), 'size', Math.round(c.w) + 'x' + Math.round(c.h));
    await click(c.x, c.y);
    await sleep(900);
    const st = JSON.parse(await guideState());
    console.log('   ->', st.count, st.screen.replace('cp-page ', ''), 'guideOn=' + st.on);
    if (!st.on) break;
  }
  console.log('final:', await ev('JSON.stringify({order: !!document.querySelector(".cp-cur"), page: (document.querySelector(".cp-page.on")||{}).className})'));
  console.log(logs.length ? logs.join(' | ') : 'no exceptions');
} catch (e) { console.error('FAIL', e.message); }
finally { try { ws && ws.close(); } catch {}; chrome.kill('SIGKILL'); }
