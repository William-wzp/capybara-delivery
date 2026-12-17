// 入口：输入 → sim → render → HUD
import RAPIER from '@dimforge/rapier3d-compat';
import { buildSchool } from './layout-school.js';
import { createSim } from './sim.js';
import { createSchoolScene } from './render-school.js';
import { createPhone, MENU } from './phone.js';
import { createPickupGame } from './pickup.js';
import { createResultModal } from './result.js';

const $ = (id) => document.getElementById(id);

function toast(big, sub, color = '#ffd166', ms = 1300) {
  const t = $('toast');
  $('toastBig').textContent = big;
  $('toastBig').style.color = color;
  $('toastSub').textContent = sub || '';
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), ms);
}

async function boot() {
  await RAPIER.init();
  const layout = buildSchool(11);
  const sim = createSim(RAPIER, layout, { manualOrders: true });
  const view = createSchoolScene($('app'), layout, sim);

  // ---- 手机系统 ----
  let offerTimer = 0;
  // 商品属性（与 pickup.js 的 SHOP_ITEMS 对应）
  const ITEM_ATTR = {
    '辣条': 'normal', '干脆面': 'normal', '玻璃瓶汽水': 'fragile', '珍珠奶茶': 'liquid',
    '冰棍': 'melt', '桶装泡面': 'normal', '西瓜': 'heavy', '鸡蛋': 'fragile',
  };
  const pickup = createPickupGame({
    onDone: () => { pickupPassed = true; },
    onFail: (why) => { pickupFailed = why; },
    onQuit: () => { pickupFailed = 'quit'; },
  });
  const resultModal = createResultModal();
  let pickupPassed = false, pickupFailed = null;
  const phone = createPhone({
    onAccept: (o) => {
      phone.clearBadge();
      // 把手机里的订单同步给 sim：目的地 + 货箱数（先空车，去小卖部取了才有货）
      const total = Math.max(1, Math.min(8, o.items.reduce((n, it) => n + it.qty, 0)));
      const p0 = sim.info().pos;
      const dist0 = Math.hypot(o.dest.x - p0.x, o.dest.z - p0.z);
      // 分层：按商品顺序铺成货塔的层（下层先放重/稳的）
      const layers = [];
      for (const it of o.items) for (let k = 0; k < it.qty && layers.length < total; k++) layers.push(ITEM_ATTR[it.name] || 'normal');
      while (layers.length < total) layers.push('normal');
      // 重的放底层（更稳）：按 heavy → normal → fragile/liquid/melt 排
      const rank = { heavy: 0, normal: 1, fragile: 2, liquid: 3, melt: 4 };
      layers.sort((a, b) => rank[a] - rank[b]);
      sim.setOrder({ dest: o.dest, total, par: Math.round(dist0 / 7 + 24), reward: o.reward, load: false, layers });
      toast('接单成功', '去小卖部取货', '#7cf0a8', 1200);
    },
    onReject: () => { offerTimer = 0; toast('已跳过', '', '#8fa0b8', 800); },
  });

  // 订单难度与商品池（参考原版数值：45% 简单 / 35% 中等 / 20% 困难）
  const CUSTOMERS = ['宿舍 302 的老王', '考研党小林', '食堂阿姨', '体育老师', '张老师', '保安大叔', '学生会的小刘', '图书馆常客'];
  function makeOffer() {
    const r = Math.random();
    let diff, n, rw;
    if (r < 0.45) { diff = '简单'; n = 2 + Math.floor(Math.random() * 2); rw = 6 + Math.floor(Math.random() * 4); }
    else if (r < 0.8) { diff = '中等'; n = 4 + Math.floor(Math.random() * 3); rw = 12 + Math.floor(Math.random() * 7); }
    else { diff = '困难'; n = 7 + Math.floor(Math.random() * 4); rw = 24 + Math.floor(Math.random() * 12); }
    const items = [];
    const pool = MENU.slice();
    for (let i = 0; i < Math.min(n, 5); i++) {
      const idx = Math.floor(Math.random() * pool.length);
      const name = pool.splice(idx, 1)[0];
      items.push({ name, qty: 1 + Math.floor(Math.random() * 2) });
    }
    const spots = layout.spots;
    const dest = spots[Math.floor(Math.random() * spots.length)];
    return {
      difficulty: diff, items, reward: rw,
      customer: dest.who || CUSTOMERS[Math.floor(Math.random() * CUSTOMERS.length)],
      destName: dest.name, dest,
      dist: 0,
    };
  }

  // ---- 输入 ----
  const keys = new Set();
  let started = false;
  addEventListener('keydown', (e) => {
    if (['w', 'a', 's', 'd', ' '].includes(e.key.toLowerCase())) e.preventDefault();
    keys.add(e.key.toLowerCase());
    if (e.key.toLowerCase() === 't') $('tuner').classList.toggle('open');
    if (e.key.toLowerCase() === 'r') sim.resetVehicle('key');
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());

  // 触屏：左下虚拟摇杆式的简单按键，右上加速
  const touch = { throttle: 0, steer: 0, handbrake: false };
  const makePad = (el, onMove, onEnd) => {
    let id = null;
    el.addEventListener('touchstart', (e) => { id = e.changedTouches[0].identifier; onMove(e.changedTouches[0], el); e.preventDefault(); }, { passive: false });
    el.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) if (t.identifier === id) onMove(t, el); e.preventDefault(); }, { passive: false });
    const end = () => { id = null; onEnd(); };
    el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
  };
  if ('ontouchstart' in window) {
    const pad = document.createElement('div');
    pad.style.cssText = 'position:fixed;inset:auto 0 0 0;height:38%;display:flex;z-index:9;pointer-events:none';
    const left = document.createElement('div');
    left.style.cssText = 'flex:1;pointer-events:auto';
    const right = document.createElement('div');
    right.style.cssText = 'width:40%;pointer-events:auto';
    pad.append(left, right);
    document.body.appendChild(pad);
    makePad(left, (t, el) => {
      const r = el.getBoundingClientRect();
      touch.steer = Math.max(-1, Math.min(1, -((t.clientX - r.left) / r.width - 0.5) * 2.6));
    }, () => { touch.steer = 0; });
    right.addEventListener('touchstart', () => { touch.throttle = 1; }, { passive: true });
    right.addEventListener('touchend', () => { touch.throttle = 0; });
  }

  function readInput() {
    const k = (c) => keys.has(c);
    return {
      throttle: (k('w') ? 1 : 0) + (k('s') ? -1 : 0) || touch.throttle,
      steer: (k('a') ? 1 : 0) + (k('d') ? -1 : 0) || touch.steer,
      handbrake: k(' ') || touch.handbrake,
    };
  }

  // ---- HUD ----
  const hud = { addr: $('addr'), who: $('who'), dist: $('dist'), count: $('count'), total: $('total'),
    kmh: $('kmh'), tiltbar: $('tiltbar'), tiltPct: $('tiltPct'), point: $('point'),
    delivered: $('delivered'), orderNo: $('orderNo'), timebar: $('timebar'), arrow: $('arrow') };
  let toastLock = 0;

  function handleEvents(events, info) {
    for (const e of events) {
      if (e.type === 'order') {
        hud.addr.textContent = e.order.dest.name;
        hud.who.textContent = '客户：' + e.order.dest.who;
        hud.total.textContent = e.order.total;
        hud.orderNo.textContent = e.order.no;
      } else if (e.type === 'lost') {
        const dir = new THREE.Vector3(e.dirX || 0, 0, e.dirZ || 0);
        view.spawnFallen(
          new THREE.Vector3(info.pos.x, info.pos.y + 1.2, info.pos.z),
          new THREE.Vector3((Math.random() - 0.5) * 4, 3.4, (Math.random() - 0.5) * 4),
          info.total - e.left
        );
        if (performance.now() - toastLock > 260) {
          toast('掉了一箱！', '慢一点，货会洒', '#ff8a7a', 900);
          toastLock = performance.now();
        }
      } else if (e.type === 'delivered') {
        const co = phone.currentOrder;
        if (co) { phone.setOrder(null); phone.clearBadge(); offerTimer = 0; }
        resultModal.show({
          ...e,
          destName: co ? co.destName : '',
          par: co ? co.par : 0,
          order: co ? { destName: co.destName } : null,
        });
      } else if (e.type === 'allLost') {
        toast('全洒了…', '扣 ' + e.penalty + ' 分，正在重新装货', '#ff8a7a', 1600);
      } else if (e.type === 'reloaded') {
        toast('重新装货完毕', '', '#9fc7e8', 900);
      } else if (e.type === 'reset') {
        if (e.reason === 'flip') toast('翻车了', '按 R 手动重置', '#ff8a7a', 1300);
      }
    }
  }

  function drawHud(info) {
    hud.dist.textContent = Math.round(info.dist);
    hud.count.textContent = info.count;
    hud.kmh.textContent = Math.round(info.speedKmh);
    hud.point.textContent = info.score;
    hud.delivered.textContent = info.delivered;
    const ratio = Math.min(1, info.tiltRatio);
    hud.tiltbar.style.width = (ratio * 100).toFixed(1) + '%';
    hud.tiltPct.textContent = Math.round(ratio * 100) + '%';
    hud.tiltPct.style.color = ratio > 0.8 ? '#ff6b5b' : ratio > 0.55 ? '#ffd166' : '';
    // 时间条
    if (info.order) {
      const left = Math.max(0, 1 - info.elapsed / info.order.par);
      hud.timebar.style.width = (left * 100).toFixed(1) + '%';
    }
    // 方向箭头：屏幕上方指向目的地
    if (info.order) {
      const dx = info.order.dest.x - info.pos.x, dz = info.order.dest.z - info.pos.z;
      const q = info.rot;
      const yaw = Math.atan2(q.y, q.w) * 2;
      const want = Math.atan2(-dz, dx);
      let a = want - yaw;
      while (a > Math.PI) a -= Math.PI * 2;
      while (a < -Math.PI) a += Math.PI * 2;
      hud.arrow.style.transform = 'translateX(-50%) rotate(' + (-a * 180 / Math.PI).toFixed(1) + 'deg)';
    }
  }

  // ---- 调参台 ----
  const TUNABLE = [
    ['engineForce', '发动机力', 80, 400, 10],
    ['maxSpeedKmh', '最高速度', 20, 90, 1],
    ['brakeForce', '刹车力', 1, 8, 0.1],
    ['steerMax', '低速转向角', 0.2, 0.9, 0.02],
    ['maxLatG', '过弯横向G上限', 0.2, 1.2, 0.02],
    ['grip', '抓地力', 2, 12, 0.5],
    ['suspStiffness', '悬挂硬度', 10, 60, 1],
    ['stability', '防侧翻辅助', 0, 2, 0.1],
    ['cargoFreq', '货塔软硬(Hz)', 1, 4, 0.1],
    ['cargoDamp', '货塔阻尼', 0.1, 1, 0.02],
    ['cargoGBase', '3箱容忍G', 0.5, 1.6, 0.02],
    ['cargoGStep', '每箱递减G', 0, 0.2, 0.005],
  ];
  const box = $('sliders');
  for (const [key, label, min, max, step] of TUNABLE) {
    const formatVal = (v) => (step >= 1 ? String(Math.round(v)) : v.toFixed(String(step).split('.')[1]?.length || 2));
    const l = document.createElement('label');
    l.innerHTML = label + ' <b></b>';
    const input = document.createElement('input');
    Object.assign(input, { type: 'range', min, max, step, value: sim.P[key] });
    l.querySelector('b').textContent = formatVal(sim.P[key]);
    const paint = () => {
      const pct = ((parseFloat(input.value) - min) / (max - min)) * 100;
      input.style.setProperty('--pct', pct.toFixed(1) + '%');
    };
    paint();
    input.addEventListener('input', () => {
      const v = parseFloat(input.value);
      sim.setParam(key, v);
      l.querySelector('b').textContent = formatVal(v);
      paint();
    });
    l.appendChild(input);
    box.appendChild(l);
  }

  // ---- 主循环 ----
  // 小卖部（取货点）：暂用离出生点最近的投递点占位。
  // 校园地图迁移后换成真正的小卖部；内部取货玩法未定，这里只留钩子。
  const shopB = layout.buildings.find((b) => b.name === '小卖部');
  // 取货点要放在建筑外沿的路边，不能放建筑中心（那是实心碰撞体，玩家走不进去）
  const shop = shopB
    ? { x: shopB.x - shopB.w / 2 - 1.6, z: shopB.z, name: '小卖部' }
    : { x: 3.4, z: 118, name: '小卖部' };

  // 小卖部取货玩法：俯视小游戏，拿齐清单才算取到货
  function startPickupGame(o) {
    pickupPassed = false; pickupFailed = null;
    pickup.open(o, { total: o.items.reduce((n, it) => n + it.qty, 0) });
  }

  let stopT = 0;

  // 引擎就绪：开场卡片上的按钮从「加载中…」变为可点击
  const startBtn = $('startBtn');
  startBtn.disabled = false;
  startBtn.textContent = '开始送外卖';
  const loadHint = document.getElementById('loadHint');
  if (loadHint) loadHint.hidden = true;

  startBtn.addEventListener('click', () => {
    $('intro').classList.add('hide');
    started = true;
    startNow = performance.now();
    phone.startGuide();
    // 引导一开始就备好一张订单，否则走到"点接单"会看到空页
    const o = makeOffer();
    o.dist = Math.hypot(o.dest.x - sim.info().pos.x, o.dest.z - sim.info().pos.z);
    phone.setOffer(o, { silent: true });
    offerTimer = 0;
  });
  let startNow = 0;

  const fixed = 1 / 60;
  let acc = 0, last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    let d = (now - last) / 1000;
    last = now;
    if (d > 0.25) d = 0.25;
    if (started && !pickup.isOpen && !resultModal.isOpen) {
      acc += d;
      let guard = 0;
      while (acc >= fixed && guard++ < 5) {
        sim.step(readInput());
        acc -= fixed;
      }
    } else {
      acc = 0;
    }
    if (pickup.isOpen) { pickup.update(d); return; }
    const info = sim.info();
    handleEvents(sim.drainEvents(), info);

    // 取货阶段：让世界里的目的地标记、HUD 距离都指向小卖部（而不是客户家）
    {
      const po0 = phone.currentOrder;
      if (po0 && po0.phase === 'pickup' && info.order) {
        info.order = Object.assign({}, info.order, { dest: shop });
        info.dist = Math.hypot(shop.x - info.pos.x, shop.z - info.pos.z);
        hud.addr.textContent = '小卖部';
        hud.who.textContent = '取货点 · 先取货';
      }
    }

    // ---- 手机：报价 / 订单 / 导航 / 地图 ----
    if (started) {
      if (!phone.guideOn) {
        const co = phone.currentOrder;
        if (!phone.hasOffer && !co) {
          offerTimer += d;
          if (offerTimer > 4.5) {
            offerTimer = 0;
            const o = makeOffer();
            o.dist = Math.hypot(o.dest.x - info.pos.x, o.dest.z - info.pos.z);
            phone.setOffer(o);
          }
        }
      }

      const o = phone.currentOrder;
      if (o && o.dest) {
        const target = o.phase === 'pickup' ? shop : o.dest;
        const dist = Math.hypot(target.x - info.pos.x, target.z - info.pos.z);
        phone.setNav({ dist, hint: o.hint });
        hud.dist.textContent = Math.round(dist);

        // 进圈停稳 0.6 秒 → 推进阶段
        // 进入小卖部范围 → 打开取货小游戏（暂停主循环）
        if (dist < 3.5 && Math.abs(info.speed) < 1.5 && o.phase === 'pickup' && !pickup.isOpen) {
          stopT += d;
          if (stopT > 0.6) {
            stopT = 0;
            startPickupGame(o);
          }
        } else { stopT = 0; }

        // 小游戏结束：拿齐了 → 上货，进「配送」阶段
        if (pickup.isOpen === false && o.phase === 'pickup' && pickupPassed) {
          pickupPassed = false;
          sim.reloadCrates();
          phone.updateOrder({ phase: 'deliver', stage: '配送中', hint: '送到 ' + o.destName });
          hud.addr.textContent = o.destName;
          hud.who.textContent = '客户：' + (o.customer || '');
          toast('取货成功', '出发 → ' + o.destName, '#7cf0a8', 1400);
        }
        // 超时/放弃 → 稍后取消这单
        if (pickup.isOpen === false && pickupFailed) {
          const why = pickupFailed; pickupFailed = null;
          if (why === 'timeout') {
            toast('取货超时', '这单取消了', '#ff8a7a', 1600);
          } else if (why === 'quit') {
            toast('放弃取货', '', '#8fa0b8', 1200);
          }
          phone.setOrder(null); phone.clearBadge(); sim.clearOrder(); offerTimer = 0;
          stopT = 0;
        }

        phone.setMap({
          road: layout.roads,
          me: { x: info.pos.x, z: info.pos.z, yaw: Math.atan2(2 * (info.rot.y * info.rot.w), 1 - 2 * info.rot.y * info.rot.y) },
          dest: target,
          shop,
          route: [{ x: info.pos.x, z: info.pos.z }, { x: 0, z: info.pos.z }, { x: 0, z: target.z }, { x: target.x, z: target.z }],
        });
      } else {
        phone.setMap({
          road: layout.roads,
          me: { x: info.pos.x, z: info.pos.z, yaw: Math.atan2(2 * (info.rot.y * info.rot.w), 1 - 2 * info.rot.y * info.rot.y) },
          dest: null, shop, route: null,
        });
      }
    }
    view.update(d, info);
    drawHud(info);
  }
  requestAnimationFrame(frame);
  window.__sim = sim;
  window.__phone = phone;
  window.__shop = shop;
  window.__pickup = pickup;
}

import * as THREE from 'three';
boot().catch((err) => {
  document.body.innerHTML = '<pre style="color:#ff8a7a;padding:24px;font:13px ui-monospace;white-space:pre-wrap">启动失败：\n' + (err && err.stack || err) + '</pre>';
});