import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { resolve } from 'node:path';
import { renameSync, rmSync, existsSync } from 'node:fs';

// game 模式：把 dev.html 打包成自包含的 dist/index.html（双击即玩）
// auto / shot：仅用于自动化验收与截图
const mode = process.env.MODE || 'game';
const INPUT = { game: resolve(process.cwd(), 'dev.html'), auto: resolve(process.cwd(), 'auto.html'), shot: resolve(process.cwd(), 'shot.html'), school: resolve(process.cwd(), 'school.html') };
const OUT = { game: 'dist', auto: 'dist-auto', shot: 'dist-shot', school: 'dist-school' };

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