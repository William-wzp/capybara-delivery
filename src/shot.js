import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { buildLayout } from './layout.js';
import { createSim } from './sim.js';
import { createRenderer } from './render.js';

async function main() {
  await RAPIER.init();
  const L = buildLayout(7);
  const sim = createSim(RAPIER, L, {});
  const view = createRenderer(document.getElementById('app'), L, sim);
  for (let i = 0; i < 240; i++) {
    const t = i / 60;
    sim.step(t < 2.0 ? { throttle: 1 } : { throttle: 0.5, steer: 0.3 });
    sim.drainEvents();
    view.update(1 / 60, sim.info());
  }
  for (let i = 0; i < 50; i++) { sim.step({ throttle: 0.45, steer: 0.05 }); view.update(1/60, sim.info()); }
  view.renderer.render(view.scene, view.camera);
  const info = sim.info();
  const d = document.createElement('div'); d.id='png'; d.textContent = view.renderer.domElement.toDataURL('image/png'); document.body.appendChild(d);
  const m = document.createElement('div'); m.id='meta';
  m.textContent = JSON.stringify({ count: info.count, total: info.total, speed: +info.speedKmh.toFixed(0), tilt: +(info.tiltRatio*100).toFixed(0), dist: +info.dist.toFixed(0), buildings: L.buildings.length });
  document.body.appendChild(m);
}
main().catch(e => { const d=document.createElement('div'); d.id='err'; d.textContent=String(e&&e.stack||e); document.body.appendChild(d); });
