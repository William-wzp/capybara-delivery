import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { resolve } from 'node:path';
import { renameSync, rmSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

// game 模式：把 dev.html 打包成自包含的 dist/index.html（双击即玩）
// auto / shot：仅用于自动化验收与截图
const mode = process.env.MODE || 'game';
const INPUT = { game: resolve(process.cwd(), 'dev.html'), auto: resolve(process.cwd(), 'auto.html'), shot: resolve(process.cwd(), 'shot.html'), school: resolve(process.cwd(), 'school.html') };
const OUT = { game: 'dist', auto: 'dist-auto', shot: 'dist-shot', school: 'dist-school' };

// 把内联的游戏脚本从 <head> 挪到 </body> 前。
// 单文件里脚本占了 99% 的字节，留在 head 里意味着浏览器要几乎下载完整个文件才能画出开场卡片；
// module 脚本本来就要等文档解析完才执行，挪到末尾语义不变，但卡片可以立刻显示。
function moveScriptToEnd() {
  const file = resolve(process.cwd(), 'dist', 'index.html');
  if (!existsSync(file)) return;
  let html = readFileSync(file, 'utf8');
  const a = html.indexOf('<script type="module"');
  if (a < 0) return;
  const openEnd = html.indexOf('>', a) + 1;
  const b = html.indexOf('</script>', openEnd) + '</script>'.length;
  if (b < openEnd) return;
  const block = html.slice(a, b);
  html = html.slice(0, a) + html.slice(b);
  const end = html.lastIndexOf('</body>');
  html = html.slice(0, end) + block + '\n' + html.slice(end);
  writeFileSync(file, html);
}

// 打包后把产物改回 index.html
function renameToIndex() {
  return {
    name: 'rename-to-index',
    closeBundle() {
      const dir = resolve(process.cwd(), 'dist');
      const from = resolve(dir, 'dev.html');
      if (existsSync(from)) {
        const to = resolve(dir, 'index.html');
        if (existsSync(to)) rmSync(to);
        renameSync(from, to);
      }
      moveScriptToEnd();
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [viteSingleFile(), mode === 'game' ? renameToIndex() : null].filter(Boolean),
  server: { port: 5178, open: '/dev.html' },
  build: {
    target: 'es2020',
    assetsInlineLimit: 100000000,
    cssCodeSplit: false,
    outDir: OUT[mode] || 'dist',
    rollupOptions: { input: INPUT[mode] },
  },
});