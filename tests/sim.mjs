// 阶段 0 无界面物理测试：不开浏览器，直接跑物理，量化手感指标
import RAPIER from '@dimforge/rapier3d-compat';
import { buildLayout } from '../src/layout.js';
import { createSim } from '../src/sim.js';
await RAPIER.init();
const L = buildLayout(7);
const overrides = JSON.parse(process.env.P || '{}');

const OPEN = { half: 400, buildings: [], trees: [], spots: [{ x: 300, z: 0, name: '远方', who: '测试' }], spawn: { x: -300, z: 0, yaw: 0 } };
function make(crates, extra = {}, layout = OPEN) {
  let seed = 1;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const g = createSim(RAPIER, layout, { rng, params: { crateBase: crates, crateMax: crates, ...overrides, ...extra } });
  for (let i = 0; i < 60; i++) g.step({});
  g.drainEvents();
  return g;
}
const upY = (q) => 1 - 2 * (q.x * q.x + q.z * q.z);
function run(g, sec, inputFn, mon) {
  const n = Math.round(sec * 60);
  for (let i = 0; i < n; i++) {
    g.step(typeof inputFn === 'function' ? inputFn(i / 60, g) : inputFn);
    if (mon) mon(g);
  }
}
function lat(g) {
  // 横向加速度近似：v * yawRate
  const av = g.chassis.angvel();
  return Math.abs(g.S.speed * av.y) / 9.81;
}
const out = [];
const rec = (name, o) => { out.push({ 场景: name, ...o }); };

// A 起步加速
{
  const g = make(3);
  let t30 = null;
  run(g, 8, { throttle: 1 }, (g) => { if (t30 === null && g.info().speedKmh >= 30) t30 = g.S.time - 1; });
  const i = g.info();
  rec('A 起步加速 8s', { '0-30km/h(s)': t30?.toFixed(2), '极速km/h': i.speedKmh.toFixed(1), 货箱: i.count + '/' + i.total });
}
// B 极速急刹
for (const n of [3, 6]) {
  const g = make(n);
  run(g, 7, { throttle: 1 });
  const v0 = g.info().speedKmh; const x0 = g.info().pos.x;
  let stopX = null, stopT = null; const t0 = g.S.time;
  run(g, 5, (t, g) => (stopX === null ? { throttle: -1 } : {}), (g) => { if (stopX === null && g.S.speed < 0.3) { stopX = g.info().pos.x; stopT = g.S.time - t0; } });
  const i = g.info();
  rec('B 极速急刹 ' + n + '箱', { 初速: v0.toFixed(0), '刹停距离m': (stopX - x0).toFixed(1), '用时s': stopT?.toFixed(2), 货箱: i.count + '/' + i.total });
}
// B2 中速温柔刹车
{
  const g = make(6);
  run(g, 3, { throttle: 0.7 });
  const v0 = g.info().speedKmh;
  run(g, 4, { throttle: -0.4 });
  const i = g.info();
  rec('B2 中速轻刹 6箱', { 初速: v0.toFixed(0), 货箱: i.count + '/' + i.total });
}
// C 极速满舵
for (const n of [3, 6]) {
  const g = make(n);
  run(g, 7, { throttle: 1 });
  let maxLat = 0, maxTilt = 0;
  run(g, 2.5, { throttle: 1, steer: 1 }, (g) => { maxLat = Math.max(maxLat, lat(g)); maxTilt = Math.max(maxTilt, Math.abs(g.S.tower.tiltZ) * 57.3); });
  const i = g.info();
  rec('C 极速满舵 ' + n + '箱', { 峰值横向g: maxLat.toFixed(2), 塔峰值倾角: maxTilt.toFixed(0), 极限: i.towerLimitDeg.toFixed(0), 货箱: i.count + '/' + i.total, 速度: i.speedKmh.toFixed(0) });
}
// D 手刹甩尾
{
  const g = make(3);
  run(g, 3.5, { throttle: 1 });
  const q0 = g.chassis.rotation(); const y0 = 2 * Math.atan2(q0.y, q0.w);
  run(g, 1.2, { throttle: 0.3, steer: 1, handbrake: true });
  const q1 = g.chassis.rotation(); const y1 = 2 * Math.atan2(q1.y, q1.w);
  const i = g.info();
  rec('D 手刹甩尾 3箱', { 转过角度: ((y1 - y0) * 57.3).toFixed(0), 货箱: i.count + '/' + i.total });
}
// E 蛇形
for (const n of [4, 7]) {
  const g = make(n);
  run(g, 5, { throttle: 1 });
  run(g, 6, (t) => ({ throttle: 0.8, steer: Math.sin(t * 2 * Math.PI / 1.6) }));
  const i = g.info();
  rec('E 高速蛇形 ' + n + '箱', { 货箱: i.count + '/' + i.total, 速度: i.speedKmh.toFixed(0) });
}
// G 撞楼
{
  const g = make(3, {}, L);
  // 沿 +X 直冲到城市边界墙
  let hit = false, vPrev = 0;
  run(g, 11, { throttle: 1 }, (g) => { if (vPrev > 8 && g.S.speed < vPrev - 3) hit = true; vPrev = g.S.speed; });
  const i = g.info();
  g.resetVehicle();
  run(g, 1, {});
  const j = g.info();
  rec('G 直冲到底', { 发生碰撞: hit, 碰后货箱: i.count + '/' + i.total, '重置后货箱': j.count + '/' + j.total, 重置后着地轮: j.wheelsOnGround });
}
// F 自动驾驶完整送货（沿路网走，验证订单闭环）
{
  const g = make(3, {}, L);
  const R = L.roads;
  const near = (v) => R.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
  function route(p, d) {
    const zr = near(p.z);
    if (Math.abs(d.x - near(d.x)) < 6) { const rx = near(d.x); return [{ x: rx, z: zr }, { x: rx, z: d.z }, d]; }
    const rz = near(d.z); const rx = near((p.x + d.x) / 2);
    return [{ x: rx, z: zr }, { x: rx, z: rz }, { x: d.x, z: rz }, d];
  }
  let wps = route(g.info().pos, g.S.order.dest), wi = 0, done = 0, t0 = g.S.time;
  const results = [];
  for (let i = 0; i < 60 * 120 && done < 3; i++) {
    const inf = g.info();
    const wp = wps[wi];
    const dx = wp.x - inf.pos.x, dz = wp.z - inf.pos.z;
    const dist = Math.hypot(dx, dz);
    const q = inf.rot; const yaw = 2 * Math.atan2(q.y, q.w);
    const want = Math.atan2(-dz, dx);
    let err = want - yaw; while (err > Math.PI) err -= 2 * Math.PI; while (err < -Math.PI) err += 2 * Math.PI;
    const last = wi === wps.length - 1;
    const vTarget = last ? Math.min(11, Math.sqrt(2 * 2.2 * Math.max(0, dist - 1.5))) : Math.min(11, 4 + Math.sqrt(2 * 2.5 * Math.max(0, dist - 3)));
    const v = inf.speed;
    let throttle = clamp((vTarget - v) * 0.6, -1, 1);
    if (last && dist < 2.5) throttle = v > 0.3 ? -0.6 : 0;
    g.step({ throttle, steer: clamp(err * 2.2, -1, 1) });
    if (!last && dist < 4) wi++;
    for (const e of g.drainEvents()) {
      if (e.type === 'delivered') {
        results.push(e.intact + '/' + e.total + ' 用时' + e.used.toFixed(0) + 's 得' + e.reward);
        done++; wps = route(g.info().pos, g.S.order.dest); wi = 0;
      }
    }
  }
  rec('F 自动送货 3单', { 完成: done, 明细: results.join(' | '), 总分: g.S.score });
}
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
// M 货量×动作 存活矩阵
{
  const acts = {
    '满油起步': (g) => run(g, 4, { throttle: 1 }),
    '中速稳转': (g) => { run(g, 2.2, { throttle: 0.7 }); run(g, 3, { throttle: 0.4, steer: 0.6 }); },
    '极速急刹': (g) => { run(g, 6, { throttle: 1 }); run(g, 3, (t, g) => (g.S.speed > 0.3 ? { throttle: -1 } : {})); },
    '极速满舵': (g) => { run(g, 6, { throttle: 1 }); run(g, 2, { throttle: 1, steer: 1 }); },
    '高速蛇形': (g) => { run(g, 5, { throttle: 1 }); run(g, 5, (t) => ({ throttle: 0.8, steer: Math.sin(t * 2 * Math.PI / 1.6) })); },
    '手刹甩尾': (g) => { run(g, 3.5, { throttle: 1 }); run(g, 1.2, { throttle: 0.3, steer: 1, handbrake: true }); run(g, 1, {}); },
  };
  for (const [name, fn] of Object.entries(acts)) {
    const row = { 场景: 'M ' + name };
    for (const n of [3, 5, 8]) {
      const g = make(n);
      let lostOnce = 0;
      fn(g);
      for (const e of g.drainEvents()) if (e.type === 'lost') lostOnce++;
      row[n + '箱掉'] = Math.min(lostOnce, n);
    }
    out.push(row);
  }
}
// H 性能
{
  const g = make(8);
  const t = performance.now();
  run(g, 10, (t) => ({ throttle: 0.7, steer: Math.sin(t) * 0.5 }));
  rec('H 性能 8箱', { '每帧物理ms': ((performance.now() - t) / 600).toFixed(3) });
}
for (const r of out) console.log(JSON.stringify(r));