// 自动化验收：构建后开无头浏览器跑 300 帧，检查渲染无误、物理正常
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const { spawn } = await import('node:child_process');
const path = await import('node:path');

const file = 'file://' + path.resolve('dist-auto/auto.html');
const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--virtual-time-budget=90000', '--dump-dom', file,
], { stdio: ['ignore', 'pipe', 'ignore'] });

let buf = '';
chrome.stdout.on('data', (d) => (buf += d));
chrome.on('close', () => {
  const m = buf.match(/id="log"[^>]*>([^<]*)/);
  const line = m ? m[1] : 'NOT FOUND';
  console.log(line.replace(/ \| /g, '\n'));
  process.exit(/FINAL:PASS/.test(line) ? 0 : 1);
});
