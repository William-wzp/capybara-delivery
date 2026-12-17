import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { buildLayout } from './layout.js';
import { createSim } from './sim.js';
import { createRenderer } from './render.js';

const log = (s) => { document.getElementById('log').textContent += ' | ' + s; };
window.onerror = (m) => log('WINDOW_ERR:' + m);
window.addEventListener('unhandledrejection', (e) => log('REJECT:' + (e.reason && e.reason.message)));

async function run() {
  log('wasm-init');
  await RAPIER.init();
  log('wasm-ok');
  const L = buildLayout(7);
  log('layout:' + L.buildings.length + '楼/' + L.trees.length + '树/' + L.spots.length + '点');
  const sim = createSim(RAPIER, L, {});
  const gl = document.createElement('canvas').getContext('webgl2');
  log('webgl2:' + !!gl);
  if (!gl) { log('FINAL:NO_WEBGL'); return; }
  const view = createRenderer(document.getElementById('app'), L, sim);
  log('render-ok');

  // 跑 5 秒：先直行加速，再转弯
  let frames = 0, err = 0;
  const t0 = performance.now();
  for (let i = 0; i < 300; i++) {
    const t = i / 60;
    const input = t < 2 ? { throttle: 1 } : t < 4 ? { throttle: 0.7, steer: Math.sin(t * 2) } : { throttle: 0.2 };
    sim.step(input);
    const info = sim.info();
    const ev = sim.drainEvents();
    for (const e of ev) if (e.type === 'lost') view.spawnFallen(
      new THREE.Vector3(info.pos.x, info.pos.y + 1.2, info.pos.z),
      new THREE.Vector3(1, 3, 1), 1);
    try { view.update(1 / 60, info); frames++; } catch (e) { err++; if (err < 3) log('RENDER_ERR:' + e.message); }
  }
  const ms = (performance.now() - t0) / 300;
  const info = sim.info();
  log('frames=' + frames + ' err=' + err);
  log('speed=' + info.speedKmh.toFixed(1) + ' count=' + info.count + '/' + info.total);
  log('pos=' + info.pos.x.toFixed(1) + ',' + info.pos.z.toFixed(1));
  log('每帧总耗时ms=' + ms.toFixed(2));
  // 检查场景对象数
  let objs = 0; view.scene.traverse(() => objs++);
  log('场景对象数=' + objs);
  log('FINAL:' + (frames > 290 && err === 0 ? 'PASS' : 'FAIL'));
}
run().catch((e) => log('FATAL:' + (e && e.stack || e)));
