import RAPIER from '@dimforge/rapier3d-compat';
import { buildLayout } from '../src/layout.js';
import { createSim } from '../src/sim.js';
await RAPIER.init();
const L = buildLayout(7);
const g = createSim(RAPIER, L, { rng: () => 0.5 });
for (let i = 0; i < 60; i++) g.step({});           // 先落地
let i0 = g.info();
console.log('落地后 y=', i0.pos.y.toFixed(3), '着地轮=', i0.wheelsOnGround, '货箱', i0.intact + '/' + i0.total);
for (let i = 0; i < 180; i++) g.step({ throttle: 1 });
let i1 = g.info();
console.log('油门3秒: 前向速度=', i1.speed.toFixed(2), 'm/s', 'ctrl.speed=', g.vehicle.currentVehicleSpeed().toFixed(2), 'dx=', (i1.pos.x - i0.pos.x).toFixed(2), 'dz=', (i1.pos.z - i0.pos.z).toFixed(2));
for (let i = 0; i < 60; i++) g.step({ throttle: 0.6, steer: 1 });
const av = g.chassis.angvel();
console.log('左转输入 yawRate=', av.y.toFixed(3), '(正=左转)', '货箱', g.info().intact);
