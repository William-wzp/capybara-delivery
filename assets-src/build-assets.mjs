// 把 Sculta 的 .sculta 源文件编译成 GLB，再转成可内联的 JS 模块
// 用法：node assets-src/build-assets.mjs [name]
// 依赖：npx sculta-3d（会自动下载，约 2MB，WASM）
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const name = process.argv[2] || 'capy';
const src = path.join(here, name + '.sculta');
const glb = path.join(here, name + '.glb');
const js = path.join(here, '..', 'src', 'assets', name + '.js');

execFileSync('npx', ['-y', 'sculta-3d@0.4.7', 'eval', '--strict', '--scene', '--out', glb, src], { stdio: 'inherit' });
const b = fs.readFileSync(glb);
const b64 = b.toString('base64');
const header = '// auto: assets-src/' + name + '.sculta -> ' + b.length + ' bytes -> base64 ' + b64.length + ' chars' + String.fromCharCode(10);
fs.writeFileSync(js, header + 'export const ' + name.toUpperCase() + '_GLB_B64 = ' + JSON.stringify(b64) + ';' + String.fromCharCode(10));
console.log('wrote', js, b64.length, 'chars');
