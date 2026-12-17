// 物理与玩法核心（不依赖 three.js，浏览器和 Node 都能跑）
//
// 关键设计决定：货物塔不用刚体堆叠，用"倒立摆"解析模型。
// 原因：实测把 3~8 个货箱真的堆在车尾，0.36g 的转向加速度就能把货箱甩出 0.65m
//（货架半宽只有 0.3m），而用软约束往回拉又会和碰撞检测打架、抖动发散。
// 倒立摆模型是：车身有横向加速度 a 时，等效重力方向偏转 atan(a/g)，
// 塔就朝反方向倾斜，倾斜超过阈值就掉货。物理上是对的，数值上绝对稳定，
// 而且倾斜角是显式的，可以直接做成 HUD 上的"货物倾斜条"。
//
// 车辆约定：车头朝本地 +X，上方 +Y，左侧 -Z。

export const DEFAULTS = {
  chassisMass: 120,
  engineForce: 220,      // 每个驱动轮的发动机力
  brakeForce: 3.0,       // 约 0.6g
  handbrakeForce: 6,
  rollResist: 0.3,
  maxSpeedKmh: 50,
  reverseKmh: 15,
  steerMax: 0.55,
  steerMinHigh: 0.16,
  steerRate: 3.2,
  maxLatG: 0.62,         // 满舵横向加速度上限
  grip: 6,
  suspStiffness: 30,
  suspCompression: 2.2,
  suspRelaxation: 3.3,
  stability: 1.0,
  // ---- 货塔 ----
  cargoFreq: 1.9,        // 塔的固有频率 Hz，越低越"软"、晃得越久
  cargoDamp: 0.34,       // 阻尼比：0.34 有回摆但不过冲太多
  cargoGBase: 1.0,       // 3 箱时能承受的横向/纵向 g
  cargoGStep: 0.045,     // 每多一箱，上限降低多少 g
  cargoGFloor: 0.42,     // 最低不会低于这个 g
  fragileMul: 0.6,       // 易碎品：加速度容忍折扣
  liquidMul: 0.7,        // 液体：倾斜容忍折扣
  heavyMul: 1.15,        // 重物：略增稳定？其实更晃
  meltTime: 90,          // 冰品融化时间（秒）
  crateBase: 3,
  crateMax: 8,
  zoneR: 3.5,
  filterA: 0.35,         // 加速度低通系数
  loseCooldown: 0.35,    // 掉一箱后多久才可能再掉（避免急刹瞬间全洒）
};

export const CH = { hx: 0.75, hy: 0.16, hz: 0.3 };
export const RACK = { x: -0.72, y: 0.3, hx: 0.26, hy: 0.03, hz: 0.26 };
export const RACK_TOP = RACK.y + RACK.hy;
export const WHEEL = { base: 0.62, track: 0.34, y: -0.2, rest: 0.25, r: 0.24 };
export const CRATE = 0.42;
export const G = 9.81;

const ENGINE_SIGN = -1;  // Rapier 正发动机力朝本地 -X，实测校准
const STEER_SIGN = 1;

function qRotate(q, v) {
  const { x, y, z, w } = q;
  const ix = w * v.x + y * v.z - z * v.y;
  const iy = w * v.y + z * v.x - x * v.z;
  const iz = w * v.z + x * v.y - y * v.x;
  const iw = -x * v.x - y * v.y - z * v.z;
  return {
    x: ix * w + iw * -x + iy * -z - iz * -y,
    y: iy * w + iw * -y + iz * -x - ix * -z,
    z: iz * w + iw * -z + ix * -y - iy * -x,
  };
}
const qConj = (q) => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w });
const qYaw = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

export function createSim(RAPIER, layout, opts = {}) {
  const P = { ...DEFAULTS, ...(opts.params || {}) };
  const rng = opts.rng || Math.random;
  const dt = 1 / 60;
  // manualOrders: 订单不再由 sim 自行生成，而由外部（手机 App）给。
  const manual = !!opts.manualOrders;

  const world = new RAPIER.World({ x: 0, y: -G, z: 0 });
  world.timestep = dt;
  world.integrationParameters.numSolverIterations = 8;

  // ---- 静态场景 ----
  const ground = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const hasTerrain = typeof layout.heightAt === 'function';
  if (hasTerrain) {
    // 坡地：Rapier heightfield。约定（已实测）：heights[i*(nc+1)+j]，i 沿 X，j 沿 Z，
    // 覆盖 [-sx/2, sx/2] × [-sz/2, sz/2]，与视觉地形 PlaneGeometry(320, 340) 对齐。
    const N = 128;
    const SX = 320, SZ = 340;
    const hf = new Float32Array((N + 1) * (N + 1));
    for (let i = 0; i <= N; i++) {
      for (let j = 0; j <= N; j++) {
        const x = (i / N - 0.5) * SX;
        const z = (j / N - 0.5) * SZ;
        hf[i * (N + 1) + j] = layout.heightAt(x, z);
      }
    }
    world.createCollider(
      RAPIER.ColliderDesc.heightfield(N, N, hf, { x: SX, y: 1, z: SZ }).setFriction(0.9),
      ground
    );
  } else {
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(layout.half + 30, 0.5, layout.half + 30).setTranslation(0, -0.5, 0).setFriction(0.9),
      ground
    );
  }
  for (const b of layout.buildings) {
    const by = b.y || 0;
    world.createCollider(RAPIER.ColliderDesc.cuboid(b.w / 2, b.h / 2, b.d / 2).setTranslation(b.x, by + b.h / 2, b.z), ground);
  }
  for (const t of layout.trees) {
    const ty = t.y || 0;
    world.createCollider(RAPIER.ColliderDesc.cylinder(1.5, 0.25 * t.s).setTranslation(t.x, ty + 1.5, t.z), ground);
  }
  const B = layout.bounds || { x0: -layout.half, x1: layout.half, z0: -layout.half, z1: layout.half };
  const cz = (B.z0 + B.z1) / 2, cx = (B.x0 + B.x1) / 2;
  for (const [x, z, hx, hz] of [
    [B.x0, cz, 0.5, (B.z1 - B.z0) / 2], [B.x1, cz, 0.5, (B.z1 - B.z0) / 2],
    [cx, B.z0, (B.x1 - B.x0) / 2, 0.5], [cx, B.z1, (B.x1 - B.x0) / 2, 0.5],
  ]) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, 30, hz).setTranslation(x, 18, z), ground);
  }

  // ---- 车身 ----
  const sp = layout.spawn;
  const chassis = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(sp.x, (hasTerrain ? layout.heightAt(sp.x, sp.z) : 0) + 0.9, sp.z)
      .setRotation(qYaw(sp.yaw))
      .setCanSleep(false)
      .setLinearDamping(0.05)
      .setAngularDamping(0.6)
  );
  const m = P.chassisMass;
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(CH.hx, CH.hy, CH.hz)
      // 重心压到车身下方，让窄轮距的小摩托不容易侧翻
      .setMassProperties(m, { x: 0, y: -0.32, z: 0 }, { x: m * 0.12, y: m * 0.24, z: m * 0.22 }, { x: 0, y: 0, z: 0, w: 1 })
      .setFriction(0.4),
    chassis
  );
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(RACK.hx, RACK.hy, RACK.hz).setTranslation(RACK.x, RACK.y, 0).setDensity(0).setFriction(1.0),
    chassis
  );

  // ---- 车轮 ----
  const vehicle = world.createVehicleController(chassis);
  const W = WHEEL;
  for (const p of [
    { x: W.base, y: W.y, z: -W.track }, { x: W.base, y: W.y, z: W.track },
    { x: -W.base, y: W.y, z: -W.track }, { x: -W.base, y: W.y, z: W.track },
  ]) vehicle.addWheel(p, { x: 0, y: -1, z: 0 }, { x: 0, y: 0, z: -1 }, W.rest, W.r);
  function applyWheelParams() {
    for (let i = 0; i < 4; i++) {
      vehicle.setWheelSuspensionStiffness(i, P.suspStiffness);
      vehicle.setWheelSuspensionCompression(i, P.suspCompression);
      vehicle.setWheelSuspensionRelaxation(i, P.suspRelaxation);
      vehicle.setWheelMaxSuspensionTravel(i, 0.2);
      vehicle.setWheelFrictionSlip(i, P.grip);
      vehicle.setWheelSideFrictionStiffness(i, 1.0);
    }
  }
  applyWheelParams();

  // ---- 状态 ----
  const S = {
    time: 0, steer: 0, speed: 0,
    score: 0, delivered: 0, cratesDelivered: 0, cratesLost: 0,
    stopTimer: 0, flipTimer: 0, reloadAt: -1,
    order: null, lastResult: null,
    layers: [],           // 每层商品属性 {attr:'fragile'|'liquid'|'heavy'|'normal'}
    combo: 0, bestCombo: 0, comboMul: 1,
    meltLeft: 0,
    tower: { count: 0, tiltX: 0, tiltZ: 0, velX: 0, velZ: 0, limit: 0 },
    acc: { x: 0, y: 0, z: 0 },
    prevV: { x: 0, y: 0, z: 0 },
    fallDirX: 0, fallDirZ: 0,
  };
  const events = [];
  const emit = (e) => events.push({ ...e, t: S.time });
  const chassisPose = () => ({ p: chassis.translation(), q: chassis.rotation() });
  const forwardDir = (q) => qRotate(q, { x: 1, y: 0, z: 0 });

  function towerLimit(n) {
    let g = Math.max(P.cargoGFloor, P.cargoGBase - (n - 1) * P.cargoGStep);
    // 商品属性：易碎/液体让容忍度更紧（取最苛刻的一层）
    let mul = 1;
    for (let i = 0; i < Math.min(n, S.layers.length); i++) {
      const a = S.layers[i];
      if (a === 'fragile') mul = Math.min(mul, P.fragileMul);
      else if (a === 'liquid') mul = Math.min(mul, P.liquidMul);
    }
    return Math.atan(Math.max(P.cargoGFloor * 0.7, g * mul));
  }

  function loadCrates(n) {
    const T = S.tower;
    T.count = n;
    T.tiltX = 0; T.tiltZ = 0; T.velX = 0; T.velZ = 0;
    T.limit = towerLimit(n);
  }

  function pickDestination() {
    const p = chassis.translation();
    const cands = layout.spots.filter((s) => {
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      return d > 40 && d < 120;
    });
    const list = cands.length ? cands : layout.spots;
    return list[Math.floor(rng() * list.length)];
  }

  function newOrder() {
    const n = Math.min(P.crateMax, P.crateBase + Math.floor(S.delivered / 2));
    const dest = pickDestination();
    const p = chassis.translation();
    const dist = Math.hypot(dest.x - p.x, dest.z - p.z);
    S.order = { no: S.delivered + 1, dest, total: n, start: S.time, par: Math.round(dist / 7 + 12) };
    loadCrates(n);
    S.stopTimer = 0;
    emit({ type: 'order', order: S.order });
  }

  function resetVehicle(reason = 'manual') {
    const { p, q } = chassisPose();
    const f = forwardDir(q);
    chassis.setTranslation({ x: p.x, y: Math.max(p.y, 0.5) + 0.6, z: p.z }, true);
    chassis.setRotation(qYaw(Math.atan2(-f.z, f.x)), true);
    chassis.setLinvel({ x: 0, y: 0, z: 0 }, true);
    chassis.setAngvel({ x: 0, y: 0, z: 0 }, true);
    S.steer = 0;
    S.flipTimer = 0;
    S.prevV = { x: 0, y: 0, z: 0 };
    S.lastLoseAt = -99;
    if (S.order) loadCrates(S.order.total);
    emit({ type: 'reset', reason });
  }

  function deliver() {
    const o = S.order;
    const intact = S.tower.count;
    const used = S.time - o.start;
    const base = intact * 10;
    const perfect = intact === o.total ? 15 : 0;
    const timeBonus = Math.max(0, Math.round(o.par - used));
    // 连击：整单送达算一次，掉货清零
    if (intact === o.total) { S.combo += 1; S.bestCombo = Math.max(S.bestCombo, S.combo); }
    else S.combo = 0;
    S.comboMul = S.combo >= 5 ? 2 : S.combo >= 3 ? 1.5 : 1;
    const reward = Math.round((base + perfect + timeBonus) * S.comboMul);
    S.score += reward;
    S.delivered += 1;
    S.cratesDelivered += intact;
    S.lastResult = { intact, total: o.total, used, base, perfect, timeBonus, reward, combo: S.combo, comboMul: S.comboMul, rewardMul: S.comboMul };
    emit({ type: 'delivered', ...S.lastResult, dest: o.dest });
    // 手动订单模式：送达后清掉订单，等手机下一单；不自动生成
    if (!manual) newOrder(); else S.order = null;
  }

  // ---- 货塔：倒立摆 ----
  function updateTower(axLocal, azLocal) {
    const T = S.tower;
    if (T.count <= 0) { T.tiltX = lerp(T.tiltX, 0, 0.2); T.tiltZ = lerp(T.tiltZ, 0, 0.2); T.velX *= 0.8; T.velZ *= 0.8; return; }
    const w = 2 * Math.PI * P.cargoFreq;
    // 惯性力让塔朝加速度反方向倾，稳态倾角 = atan(a/g)
    const targetX = -Math.atan2(axLocal, G);
    const targetZ = -Math.atan2(azLocal, G);
    for (const [k, tg] of [['X', targetX], ['Z', targetZ]]) {
      const tilt = 'tilt' + k, vel = 'vel' + k;
      const acc = w * w * (tg - T[tilt]) - 2 * P.cargoDamp * w * T[vel];
      T[vel] += acc * dt;
      T[tilt] += T[vel] * dt;
    }
  }

  function checkTowerFall() {
    const T = S.tower;
    if (T.count <= 0) return;
    if (S.time - (S.lastLoseAt ?? -99) < P.loseCooldown) return;
    const mag = Math.hypot(T.tiltX, T.tiltZ);
    if (mag > T.limit) {
      S.lastLoseAt = S.time;
      T.count -= 1;
      S.cratesLost += 1;
      S.combo = 0; S.comboMul = 1;
      // 掉货时塔被"抽掉一根"，回弹一下
      // 塔变矮：倾角和角速度都收敛一半
      T.tiltX *= 0.5; T.tiltZ *= 0.5;
      T.velX *= 0.5; T.velZ *= 0.5;
      T.limit = towerLimit(Math.max(1, T.count));
      S.fallDirX = T.tiltX / (mag || 1);
      S.fallDirZ = T.tiltZ / (mag || 1);
      emit({ type: 'lost', left: T.count, dirX: S.fallDirX, dirZ: S.fallDirZ });
      if (T.count === 0 && S.reloadAt < 0) {
        S.reloadAt = S.time + 1.5;
        S.score = Math.max(0, S.score - 10);
        emit({ type: 'allLost', penalty: 10 });
      }
    }
  }

  // ---- 每帧 ----
  function step(input) {
    const throttle = clamp(input.throttle || 0, -1, 1);
    const steerIn = clamp(input.steer || 0, -1, 1); // +1 = 左
    const handbrake = !!input.handbrake;

    const { p, q } = chassisPose();
    const f = forwardDir(q);
    const lv = chassis.linvel();
    const v = lv.x * f.x + lv.y * f.y + lv.z * f.z;
    S.speed = v;
    const vmax = P.maxSpeedKmh / 3.6;

    // 转向：高速时限制角度，并按横向加速度上限收窄
    const kk = clamp(Math.abs(v) / vmax, 0, 1);
    const wb = WHEEL.base * 2;
    const latLimit = Math.atan((P.maxLatG * G * wb) / Math.max(v * v, 1));
    const target = steerIn * Math.min(lerp(P.steerMax, P.steerMinHigh, kk), latLimit);
    const ds = P.steerRate * dt;
    S.steer += clamp(target - S.steer, -ds, ds);
    vehicle.setWheelSteering(0, S.steer * STEER_SIGN);
    vehicle.setWheelSteering(1, S.steer * STEER_SIGN);

    // 油门 / 刹车 / 倒车
    let engine = 0, brake = 0;
    if (throttle > 0.05) {
      if (v < -0.5) brake = P.brakeForce * throttle;
      else engine = P.engineForce * throttle * clamp(1 - (v / vmax) ** 3, 0, 1);
    } else if (throttle < -0.05) {
      if (v > 0.5) brake = P.brakeForce * -throttle;
      else engine = -P.engineForce * 0.6 * -throttle * clamp(1 - (-v / (P.reverseKmh / 3.6)) ** 2, 0, 1);
    } else {
      brake = P.rollResist;
    }
    for (let i = 0; i < 4; i++) {
      vehicle.setWheelEngineForce(i, i >= 2 ? engine * ENGINE_SIGN : 0);
      vehicle.setWheelBrake(i, brake + (handbrake && i >= 2 ? P.handbrakeForce : 0));
    }
    const rearGrip = handbrake ? P.grip * 0.35 : P.grip;
    vehicle.setWheelFrictionSlip(2, rearGrip);
    vehicle.setWheelFrictionSlip(3, rearGrip);
    vehicle.updateVehicle(dt);

    // 防侧翻辅助
    if (P.stability > 0) {
      const up = qRotate(q, { x: 0, y: 1, z: 0 });
      const right = qRotate(q, { x: 0, y: 0, z: 1 });
      const roll = Math.asin(clamp(-right.y, -1, 1));
      const av = chassis.angvel();
      const rollRate = av.x * f.x + av.y * f.y + av.z * f.z;
      const Ix = m * 0.12;
      const tq = -(roll * 70 + rollRate * 9) * Ix * P.stability;
      chassis.applyTorqueImpulse({ x: f.x * tq * dt, y: f.y * tq * dt, z: f.z * tq * dt }, true);
      if (up.y < 0.35) S.flipTimer += dt; else S.flipTimer = 0;
    }

    world.step();
    S.time += dt;

    // ---- 车体本地加速度（给货塔用）----
    const lv2 = chassis.linvel();
    const q2 = chassis.rotation();
    const axW = (lv2.x - S.prevV.x) / dt, ayW = (lv2.y - S.prevV.y) / dt, azW = (lv2.z - S.prevV.z) / dt;
    S.prevV = { x: lv2.x, y: lv2.y, z: lv2.z };
    const aL = qRotate(qConj(q2), { x: axW, y: ayW, z: azW });
    // 低通，滤掉物理求解器的抖动
    S.acc.x = lerp(S.acc.x, aL.x, P.filterA);
    S.acc.z = lerp(S.acc.z, aL.z, P.filterA);
    updateTower(S.acc.x, S.acc.z);
    checkTowerFall();

    // 全洒了：一秒半后原地重新装货
    if (S.reloadAt > 0 && S.time >= S.reloadAt) {
      S.reloadAt = -1;
      if (S.order) loadCrates(S.order.total);
      emit({ type: 'reloaded' });
    }

    // ---- 投递：进圈停稳 0.5 秒 ----
    if (S.order && S.reloadAt < 0) {
      const d = Math.hypot(p.x - S.order.dest.x, p.z - S.order.dest.z);
      if (d < P.zoneR && Math.abs(S.speed) < 1.5) S.stopTimer += dt; else S.stopTimer = 0;
      if (S.stopTimer > 0.5) { S.stopTimer = 0; deliver(); }
    }

    if (S.flipTimer > 1.5) resetVehicle('flip');
  }

  function setParam(key, val) {
    P[key] = val;
    if (['suspStiffness', 'suspCompression', 'suspRelaxation', 'grip'].includes(key)) applyWheelParams();
    if (key === 'cargoGBase' || key === 'cargoGStep' || key === 'cargoGFloor') S.tower.limit = towerLimit(S.tower.count);
  }

  function info() {
    const { p, q } = chassisPose();
    const o = S.order;
    const T = S.tower;
    return {
      pos: p, rot: q,
      speedKmh: Math.abs(S.speed) * 3.6,
      speed: S.speed,
      steer: S.steer,
      count: T.count,
      total: o ? o.total : 0,
      tiltMag: Math.hypot(T.tiltX, T.tiltZ),
      tiltRatio: T.limit > 0 ? Math.hypot(T.tiltX, T.tiltZ) / T.limit : 0,
      tiltX: T.tiltX, tiltZ: T.tiltZ,
      dist: o ? Math.hypot(o.dest.x - p.x, o.dest.z - p.z) : 0,
      elapsed: o ? S.time - o.start : 0,
      order: o,
      score: S.score,
      delivered: S.delivered,
      layers: S.layers.slice(),
      combo: S.combo, comboMul: S.comboMul,
      accG: Math.hypot(S.acc.x, S.acc.z) / G,
      towerLimitDeg: (T.limit * 180) / Math.PI,
      tiltDeg: (Math.hypot(T.tiltX, T.tiltZ) * 180) / Math.PI,
      wheelsOnGround: [0, 1, 2, 3].filter((i) => vehicle.wheelIsInContact(i)).length,
    };
  }

  if (!manual) newOrder();

  // 外部订单（手机接单后调用）：setOrder({dest, total, par, reward, load})
  function setOrder(o) {
    S.order = { no: S.delivered + 1, dest: o.dest, total: o.total, start: S.time, par: o.par || 90, reward: o.reward || 0 };
    S.layers = (o.layers || []).slice(0, o.total);
    while (S.layers.length < o.total) S.layers.push('normal');
    loadCrates(o.load === false ? 0 : o.total);
    S.stopTimer = 0;
    emit({ type: 'order', order: S.order });
  }
  function clearOrder() { S.order = null; }

  return {
    world, chassis, vehicle, P, S, dt,
    step, setParam, info, resetVehicle, setOrder, clearOrder,
    reloadCrates: () => S.order && loadCrates(S.order.total),
    drainEvents: () => events.splice(0, events.length),
    wheel: (i) => ({
      steer: vehicle.wheelSteering(i) || 0,
      rot: vehicle.wheelRotation(i) || 0,
      susp: vehicle.wheelSuspensionLength(i) ?? WHEEL.rest,
      contact: vehicle.wheelIsInContact(i),
    }),
  };
}