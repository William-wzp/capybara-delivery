// 小卖部取货玩法：俯视 2D 画布，限时 45 秒，视野受限（只能看到身边一圈），按清单拿齐所有商品。
// 设计参考原版超市段：视野半径小 → 搜索焦虑；地面湿滑 → 惯性；拿齐才能结账。
import { SHOP_SHELVES, SHOP_W, SHOP_D, SHOP_ITEMS } from './layout-school.js';

const ITEM_BY_NAME = {};
for (const it of SHOP_ITEMS) ITEM_BY_NAME[it.name] = it;

function hex(c) { return '#' + c.toString(16).padStart(6, '0'); }

export function createPickupGame(opts = {}) {
  const wrap = document.createElement('div');
  wrap.id = 'pickupOverlay';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:60;background:#070a0e;display:none;';
  const cv = document.createElement('canvas');
  cv.style.cssText = 'display:block;width:100%;height:100%;';
  wrap.appendChild(cv);
  document.body.appendChild(wrap);

  let open = false, done = false;
  const st = {
    t: 0, limit: 45,
    px: 7, pz: 6.8, vx: 0, vz: 0,
    items: [],           // {name, color, x, z, got}
    total: 0, got: 0,
    result: null, resultAt: 0,
    hint: '',
    keys: new Set(),
  };

  // ---- 键盘 ----
  function onKey(e, down) {
    if (!open) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      if (down) st.keys.add(k); else st.keys.delete(k);
      e.preventDefault();
      return;
    }
    if (down && k === 'escape') finish('quit');
  }
  const kd = (e) => onKey(e, true);
  const ku = (e) => onKey(e, false);
  addEventListener('keydown', kd);
  addEventListener('keyup', ku);

  // ---- 布局：把订单商品摆到货架上 ----
  function buildItems(order) {
    const list = [];
    let left = st.total;
    for (const it of (order.items || [])) {
      for (let k = 0; k < it.qty && left > 0; k++) {
        const def = ITEM_BY_NAME[it.name] || { color: 0xcccccc };
        const sh = SHOP_SHELVES[Math.floor(Math.random() * SHOP_SHELVES.length)];
        const x = sh.x - sh.w / 2 + 0.5 + Math.random() * (sh.w - 1);
        const z = (Math.random() < 0.5 ? sh.z - 0.35 : sh.z + 0.35);
        list.push({ name: it.name, color: def.color, x, z, got: false });
        left--;
      }
    }
    return list;
  }

  // 注入 CSS：取货时隐藏手机、引导、HUD
  if (!document.getElementById('pickupCss')) {
    const st2 = document.createElement('style');
    st2.id = 'pickupCss';
    st2.textContent = 'body.pickup-on .cp-phone,body.pickup-on .cp-phone-btn,body.pickup-on .cp-guide,body.pickup-on .hud,body.pickup-on #tuner{display:none!important}body.pickup-on #resultModal{display:none!important}';
    document.head.appendChild(st2);
  }

  function openGame(order, cfg) {
    st.total = cfg && cfg.total ? cfg.total : order.items.reduce((n, it) => n + it.qty, 0);
    st.items = buildItems(order);
    st.t = 0; st.got = 0; st.result = null;
    st.px = 7; st.pz = 6.9; st.vx = 0; st.vz = 0;
    st.keys.clear();
    st.limit = (cfg && cfg.limit) || 45;
    done = false;
    open = true;
    wrap.style.display = 'block';
    document.body.classList.add('pickup-on');
  }
  function close() {
    open = false;
    wrap.style.display = 'none';
    document.body.classList.remove('pickup-on');
    st.keys.clear();
  }
  function finish(result) {
    if (done) return;
    done = true;
    st.result = result;
    st.resultAt = performance.now() / 1000;
    setTimeout(() => {
      if (result === 'done') { close(); opts.onDone && opts.onDone(); }
      else if (result === 'quit') { close(); opts.onQuit && opts.onQuit(); }
      else { close(); opts.onFail && opts.onFail(result); }
    }, result === 'done' ? 650 : 1300);
  }

  // ---- 碰撞：圆(p) vs 货架矩形 ----
  function collide() {
    const r = 0.3;
    for (const sh of SHOP_SHELVES) {
      const x0 = sh.x - sh.w / 2 - r, x1 = sh.x + sh.w / 2 + r;
      const z0 = sh.z - sh.d / 2 - r, z1 = sh.z + sh.d / 2 + r;
      if (st.px > x0 && st.px < x1 && st.pz > z0 && st.pz < z1) {
        const dxl = st.px - x0, dxr = x1 - st.px, dzl = st.pz - z0, dzr = z1 - st.pz;
        const m = Math.min(dxl, dxr, dzl, dzr);
        if (m === dxl) st.px = x0; else if (m === dxr) st.px = x1;
        else if (m === dzl) st.pz = z0; else st.pz = z1;
      }
    }
    st.px = Math.max(0.4, Math.min(SHOP_W - 0.4, st.px));
    st.pz = Math.max(0.4, Math.min(SHOP_D - 0.4, st.pz));
  }

  // ---- 每帧更新 ----
  function update(dt) {
    if (!open) return;
    // 结束后短暂停留展示结果
    if (done) { draw(); return; }

    st.t += dt;
    const k = st.keys;
    let ax = 0, az = 0;
    if (k.has('a') || k.has('arrowleft')) ax -= 1;
    if (k.has('d') || k.has('arrowright')) ax += 1;
    if (k.has('w') || k.has('arrowup')) az -= 1;
    if (k.has('s') || k.has('arrowdown')) az += 1;
    const len = Math.hypot(ax, az) || 1;
    ax /= len; az /= len;
    const ACC = 16, FRICT = 8.5;   // 地面湿滑：加速快、停下慢
    st.vx += ax * ACC * dt; st.vz += az * ACC * dt;
    st.vx *= Math.exp(-FRICT * dt); st.vz *= Math.exp(-FRICT * dt);
    st.px += st.vx * dt; st.pz += st.vz * dt;
    collide();

    // 拾取：贴近即拿
    for (const it of st.items) {
      if (it.got) continue;
      if (Math.hypot(it.x - st.px, it.z - st.pz) < 0.62) {
        it.got = true; st.got++;
        opts.onPick && opts.onPick(it.name);
      }
    }
    if (st.got >= st.total && !done) { finish('done'); return; }
    if (st.t >= st.limit && !done) { finish('timeout'); return; }
    draw();
  }

  // ---- 绘制 ----
  function draw() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const W = innerWidth, H = innerHeight;
    if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#070a0e'; g.fillRect(0, 0, W, H);

    // 世界 → 屏幕
    const padX = 70, padTop = 96, padBot = 84;
    const s = Math.min((W - padX * 2) / SHOP_W, (H - padTop - padBot) / SHOP_D);
    const ox = (W - SHOP_W * s) / 2, oy = padTop + (H - padTop - padBot - SHOP_D * s) / 2;
    const X = (x) => ox + x * s, Z = (z) => oy + z * s;

    // 地板
    g.fillStyle = '#1a222c';
    g.beginPath(); g.roundRect(ox, oy, SHOP_W * s, SHOP_D * s, 14); g.fill();
    g.strokeStyle = '#2b3744'; g.lineWidth = 2; g.stroke();
    // 地砖网格
    g.strokeStyle = 'rgba(255,255,255,.035)'; g.lineWidth = 1;
    for (let x = 0; x <= SHOP_W; x++) { g.beginPath(); g.moveTo(X(x), oy); g.lineTo(X(x), oy + SHOP_D * s); g.stroke(); }
    for (let z = 0; z <= SHOP_D; z++) { g.beginPath(); g.moveTo(ox, Z(z)); g.lineTo(ox + SHOP_W * s, Z(z)); g.stroke(); }

    // 货架
    for (const sh of SHOP_SHELVES) {
      const x = X(sh.x - sh.w / 2), y = Z(sh.z - sh.d / 2), w = sh.w * s, h = sh.d * s;
      g.fillStyle = '#3b4a5a';
      g.beginPath(); g.roundRect(x, y, w, h, 6); g.fill();
      g.strokeStyle = '#56697e'; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = 'rgba(255,255,255,.45)';
      g.font = '11px "PingFang SC",sans-serif'; g.textAlign = 'center';
      g.fillText(sh.label, x + w / 2, y + h / 2 + 4);
    }

    // 商品
    for (const it of st.items) {
      if (it.got) continue;
      const cx = X(it.x), cy = Z(it.z);
      g.beginPath(); g.arc(cx, cy, 11, 0, Math.PI * 2);
      g.fillStyle = hex(it.color); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2; g.stroke();
      g.fillStyle = 'rgba(0,0,0,.55)'; g.font = '9px "PingFang SC",sans-serif'; g.textAlign = 'center';
      g.fillText(it.name.slice(0, 4), cx, cy + 24);
    }

    // 玩家（水豚）
    const px = X(st.px), pz = Z(st.pz);
    g.beginPath(); g.arc(px, pz, 16, 0, Math.PI * 2); g.fillStyle = '#b8844c'; g.fill();
    g.strokeStyle = '#fff3d0'; g.lineWidth = 2.5; g.stroke();
    g.beginPath(); g.arc(px - 9, pz - 12, 5, 0, Math.PI * 2); g.arc(px + 9, pz - 12, 5, 0, Math.PI * 2);
    g.fillStyle = '#8a6036'; g.fill();
    g.beginPath(); g.arc(px - 5, pz - 2, 2.4, 0, Math.PI * 2); g.arc(px + 5, pz - 2, 2.4, 0, Math.PI * 2);
    g.fillStyle = '#221a10'; g.fill();
    // 地图上的朝向小三角
    const sp = Math.hypot(st.vx, st.vz);
    if (sp > 0.4) {
      const ang = Math.atan2(st.vz, st.vx);
      g.beginPath(); g.arc(px + Math.cos(ang) * 26, pz + Math.sin(ang) * 26, 3.5, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255,255,255,.55)'; g.fill();
    }

    // ---- 视野受限：以玩家为圆心挖一个洞，其余压暗 ----
    const visR = 3.4 * s;
    const grad = g.createRadialGradient(px, pz, visR * 0.42, px, pz, visR);
    grad.addColorStop(0, 'rgba(6,9,13,0)');
    grad.addColorStop(0.55, 'rgba(6,9,13,.55)');
    grad.addColorStop(1, 'rgba(6,9,13,.97)');
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    // 圈外再补一层，保证全黑
    g.save();
    g.beginPath(); g.rect(0, 0, W, H);
    g.arc(px, pz, visR, 0, Math.PI * 2, true);
    g.fillStyle = 'rgba(6,9,13,.96)'; g.fill('evenodd');
    g.restore();

    // ---- HUD ----
    // 顶部倒计时条
    const left = Math.max(0, 1 - st.t / st.limit);
    g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(padX, 40, W - padX * 2, 8);
    g.fillStyle = left > 0.35 ? '#6fe29a' : left > 0.15 ? '#ffd166' : '#ff6b5b';
    g.fillRect(padX, 40, (W - padX * 2) * left, 8);
    g.fillStyle = '#fff'; g.font = 'bold 15px "PingFang SC",sans-serif'; g.textAlign = 'left';
    g.fillText('小卖部取货', padX, 30);
    g.textAlign = 'right';
    g.fillText(Math.ceil(Math.max(0, st.limit - st.t)) + 's', W - padX, 30);

    // 左上清单
    g.textAlign = 'left';
    g.font = '12px "PingFang SC",sans-serif';
    let y = 76;
    g.fillStyle = 'rgba(255,255,255,.55)';
    g.fillText('清单  ' + st.got + '/' + st.total, padX, y); y += 18;
    const seen = {};
    for (const it of st.items) {
      if (!seen[it.name]) seen[it.name] = { qty: 0, got: 0 };
      seen[it.name].qty++;
      if (it.got) seen[it.name].got++;
    }
    for (const nm in seen) {
      const v = seen[nm];
      g.fillStyle = v.got >= v.qty ? '#6fe29a' : 'rgba(255,255,255,.85)';
      g.fillText((v.got >= v.qty ? '✓ ' : '· ') + nm + ' ' + v.got + '/' + v.qty, padX, y);
      y += 16;
    }
    g.fillStyle = 'rgba(255,255,255,.35)'; g.font = '11px "PingFang SC",sans-serif';
    g.fillText('WASD / 方向键 移动 · Esc 放弃', padX, H - 26);

    // 结果遮罩
    if (done) {
      g.fillStyle = 'rgba(5,8,12,.72)'; g.fillRect(0, 0, W, H);
      g.textAlign = 'center';
      if (st.result === 'done') {
        g.fillStyle = '#7cf0a8'; g.font = 'bold 34px "PingFang SC",sans-serif';
        g.fillText('拿齐了！', W / 2, H / 2);
      } else if (st.result === 'timeout') {
        g.fillStyle = '#ff7a6b'; g.font = 'bold 34px "PingFang SC",sans-serif';
        g.fillText('超时了…', W / 2, H / 2);
        g.fillStyle = 'rgba(255,255,255,.6)'; g.font = '15px "PingFang SC",sans-serif';
        g.fillText('没拿齐货，这单黄了', W / 2, H / 2 + 36);
      }
    }
  }

  return {
    open: openGame, close, update, draw,
    get isOpen() { return open; },
    get state() { return st; },
  };
}
