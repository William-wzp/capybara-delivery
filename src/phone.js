// 手机系统：纯 DOM（不建模）。原版 CapyFood 也是 DOM 实现。
import css from './phone.css?inline';

const APPS = [
  { id: 'food', name: '水豚外卖', color: 'linear-gradient(160deg,#ff6b5b,#d92f2f)', svg: 'food' },
  { id: 'map', name: '校园地图', color: 'linear-gradient(160deg,#79d0f0,#2f8fd9)', svg: 'map' },
  { id: 'music', name: '水豚电台', color: 'linear-gradient(160deg,#3a3f4a,#15181d)', svg: 'music' },
  { id: 'set', name: '设置', color: 'linear-gradient(160deg,#b8bcc4,#7c828c)', svg: 'cog' },
];

const ICONS = {
  food: '<svg viewBox="0 0 24 24" fill="none"><path d="M4 15c0-4 3.6-7 8-7s8 3 8 7" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/><rect x="5.5" y="13.5" width="13" height="5.5" rx="2.2" fill="#fff"/><circle cx="9" cy="16.2" r="1.05" fill="#d92f2f"/><circle cx="15" cy="16.2" r="1.05" fill="#d92f2f"/></svg>',
  map: '<svg viewBox="0 0 24 24" fill="none"><path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20V6.5Z" fill="#1d6a9c" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 4v13.5M15 6.5V20" stroke="#fff" stroke-width="1.2"/></svg>',
  music: '<svg viewBox="0 0 24 24" fill="none"><path d="M9 18V6.5l10-2v11" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><circle cx="6.5" cy="18" r="2.6" fill="#fff"/><circle cx="16.5" cy="15.5" r="2.6" fill="#fff"/></svg>',
  cog: '<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="3.1" stroke="#fff" stroke-width="1.7"/><path d="M12 3.4v2.2M12 18.4v2.2M20.6 12h-2.2M5.6 12H3.4M17.9 6.1l-1.6 1.6M7.7 16.3l-1.6 1.6M17.9 17.9l-1.6-1.6M7.7 7.7 6.1 6.1" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/></svg>',
};

export const MENU = ['辣条', '干脆面', '玻璃瓶汽水', '珍珠奶茶', '冰棍', '桶装泡面', '西瓜', '鸡蛋'];
export const ITEM_COLOR = {
  '辣条': '#e05e3a', '干脆面': '#e8b84a', '玻璃瓶汽水': '#5fbf8a', '珍珠奶茶': '#c99a6a',
  '冰棍': '#8fd3e8', '桶装泡面': '#e0904a', '西瓜': '#4fa860', '鸡蛋': '#f0e2c0',
};

export function createPhone(opts = {}) {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  const root = document.createElement('div');
  root.className = 'cp-phone';

  const now = () => {
    const d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  };

  root.innerHTML = [
    '<div class="cp-screen">',
    '  <div class="cp-island"></div>',
    '  <div class="cp-status"><span class="tm">' + now() + '</span>',
    '    <span class="right"><span class="cp-bars"><i></i><i></i><i></i><i></i></span>',
    '    <span class="cp-batt"></span></span></div>',
    '  <div class="cp-pages"></div>',
    '  <div class="cp-homebar"><i></i></div>',
    '</div>',
  ].join('');

  const pages = root.querySelector('.cp-pages');
  const state = { screen: 'lock', app: null, offer: null, order: null };

  // ---------- 锁屏 ----------
  const lock = document.createElement('div');
  lock.className = 'cp-page cp-lock on';
  lock.innerHTML = [
    '<div class="dim"></div>',
    '<div class="clock"><div class="date" id="cpDate"></div><div class="time" id="cpTime"></div></div>',
    '<div class="hint"><span class="chev">︿</span>向上滑动解锁</div>',
  ].join('');
  pages.appendChild(lock);

  // ---------- 主屏 ----------
  const home = document.createElement('div');
  home.className = 'cp-page cp-home';
  home.innerHTML = [
    '<div class="cp-grid">',
    APPS.map((a) => [
      '<div class="cp-app" data-app="' + a.id + '">',
      '  <div class="ic" style="background:' + a.color + '">' + ICONS[a.svg],
      '    <span class="badge" data-badge="' + a.id + '"></span></div>',
      '  <div class="nm">' + a.name + '</div>',
      '</div>',
    ].join('')).join(''),
    '</div>',
    '<div class="cp-dock">',
    APPS.slice(0, 3).map((a) => '<div class="cp-app" data-app="' + a.id + '"><div class="ic" style="background:' + a.color + '">' + ICONS[a.svg] + '</div></div>').join(''),
    '</div>',
  ].join('');
  pages.appendChild(home);

  // ---------- 外卖 App ----------
  const food = document.createElement('div');
  food.className = 'cp-page';
  food.innerHTML = [
    '<div class="cp-bar"><span class="bk" data-act="home">‹</span><span class="ttl">水豚外卖</span>',
    '  <span class="rt" id="cpCount">0 单</span></div>',
    '<div class="cp-app-body" id="cpFoodBody"></div>',
  ].join('');
  pages.appendChild(food);

  // ---------- 地图 App ----------
  const map = document.createElement('div');
  map.className = 'cp-page';
  map.innerHTML = [
    '<div class="cp-bar"><span class="bk" data-act="home">‹</span><span class="ttl">校园地图</span>',
    '  <span class="rt">实时</span></div>',
    '<div class="cp-map-wrap"><canvas id="cpMap"></canvas>',
    '  <div class="cp-nav-info"><div class="t">导航中</div>',
    '    <div class="d" id="cpNavD">— m</div><div class="s" id="cpNavS">—</div></div>',
    '</div>',
  ].join('');
  pages.appendChild(map);

  // ---------- 音乐 App ----------
  const music = document.createElement('div');
  music.className = 'cp-page';
  music.innerHTML = [
    '<div class="cp-bar"><span class="bk" data-act="home">‹</span><span class="ttl">水豚电台</span></div>',
    '<div class="cp-music">',
    '  <div class="cp-cover"><span class="em">🎧</span></div>',
    '  <div class="cp-tt">黄昏的操场</div>',
    '  <div class="cp-ar">Capy FM · 校园广播</div>',
    '  <div class="cp-prog"><div class="bar"><i id="cpProg"></i></div>',
    '    <div class="tm"><span id="cpNow">1:12</span><span>3:45</span></div></div>',
    '  <div class="cp-ctrl"><button>⏮</button><button class="big" id="cpPlay">▶</button><button>⏭</button></div>',
    '</div>',
  ].join('');
  pages.appendChild(music);

  // ---------- 设置 App ----------
  const set = document.createElement('div');
  set.className = 'cp-page';
  set.innerHTML = [
    '<div class="cp-bar"><span class="bk" data-act="home">‹</span><span class="ttl">设置</span></div>',
    '<div class="cp-set">',
    '  <div class="cp-row"><span class="k">🎵</span>音乐音量<span class="v">70%</span></div>',
    '  <div class="cp-row"><span class="k">🔊</span>音效音量<span class="v">85%</span></div>',
    '  <div class="cp-row"><span class="k">🖱️</span>鼠标灵敏度<span class="v">1.0</span></div>',
    '  <div class="cp-row"><span class="k">🎨</span>画质<span class="v">中</span></div>',
    '  <div class="cp-row"><span class="k">📖</span>操作说明<span class="v">›</span></div>',
    '</div>',
  ].join('');
  pages.appendChild(set);

  document.body.appendChild(root);

  // ---------- 手机收起按钮 ----------
  const toggle = document.createElement('div');
  toggle.className = 'cp-phone-btn';
  toggle.innerHTML = '<span>📱</span><span class="b2" id="cpToggleBadge"></span>';
  document.body.appendChild(toggle);
  let stowed = false;
  toggle.addEventListener('click', () => {
    stowed = !stowed;
    root.classList.toggle('stowed', stowed);
  });

  function applyScreen(name) {
    for (const el of pages.children) el.classList.remove('on');
    // 注意：这里不能叫 map，会和页面元素 map 同名，导致 TDZ 报错
    const dict = { lock, home, food, map, music, set };
    (dict[name] || home).classList.add('on');
    state.screen = name;
  }

  // 所有切屏都走这里，这样引导才能在任何一次跳转后推进
  function show(name) {
    applyScreen(name);
    if (!guideOn) return;
    const st = STEPS[gi];
    if (st && st.adv === 'screen:' + name) setTimeout(nextStep, 420);
    else setTimeout(placeRing, 320);
  }

  // 解锁
  let touchY = null;
  lock.addEventListener('pointerdown', (e) => { touchY = e.clientY; });
  lock.addEventListener('pointerup', (e) => {
    if (touchY !== null && touchY - e.clientY > 40) show('home');
    touchY = null;
  });
  lock.addEventListener('click', () => show('home'));

  // 返回 + 应用切换
  root.addEventListener('click', (e) => {
    const bk = e.target.closest('[data-act="home"]');
    if (bk) { show('home'); return; }
    const app = e.target.closest('[data-app]');
    if (app) {
      const id = app.dataset.app;
      state.app = id;
      show(id);
      if (id === 'map') drawMap();
    }
  });
  root.querySelector('.cp-homebar').addEventListener('click', () => show('home'));

  // ---------- 渲染报价 / 当前订单 ----------
  const body = root.querySelector('#cpFoodBody');

  function renderFood() {
    const o = state.offer, cur = state.order;
    const html = [];
    if (o) {
      const dcls = o.difficulty === '简单' ? 'd-easy' : o.difficulty === '中等' ? 'd-mid' : 'd-hard';
      html.push('<div class="cp-offer">');
      html.push('<div class="diff ' + dcls + '">' + o.difficulty + '</div>');
      html.push('<div class="tag">新订单</div>');
      html.push('<div class="money">¥' + o.reward + '</div>');
      html.push('<div class="meta">' + o.customer + ' · ' + o.destName + '</div>');
      html.push('<div class="items">');
      for (const it of o.items) {
        html.push('<div class="it"><i style="background:' + (ITEM_COLOR[it.name] || '#888') + '"></i>' +
          it.name + '<span class="q">×' + it.qty + '</span></div>');
      }
      html.push('</div>');
      html.push('<div class="cp-timer"><i id="cpOfferBar"></i></div>');
      html.push('<div class="cp-btns"><button class="cp-btn ghost" data-act="reject">不接</button>');
      html.push('<button class="cp-btn primary" data-act="accept">接单</button></div>');
      html.push('</div>');
    }
    if (cur) {
      html.push('<div class="cp-cur" style="margin-top:' + (o ? '10px' : '0') + '">');
      html.push('<div class="h"><span>配送中</span><span>' + cur.stage + '</span></div>');
      html.push('<div class="addr">' + cur.destName + '</div>');
      html.push('<div class="who">客户：' + cur.customer + '</div>');
      html.push('<div class="row"><span class="num" id="cpDist">' + Math.round(cur.dist) + '</span><span class="unit">米</span></div>');
      html.push('<div class="cp-step"><i class="dot"></i>' + cur.hint + '</div>');
      html.push('</div>');
    }
    if (!o && !cur) {
      html.push('<div style="padding:34px 12px;text-align:center;color:rgba(255,255,255,.4);font-size:12.5px;line-height:1.9">');
      html.push('正在等待新订单…<br><span style="font-size:11px">骑上小电驴，别停在原地</span></div>');
    }
    body.innerHTML = html.join('');
  }

  // 接单 / 拒绝
  body.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]');
    if (!act) return;
    if (act.dataset.act === 'accept' && state.offer) {
      const o = state.offer;
      state.offer = null;
      state.order = {
        dest: o.dest, destName: o.destName, customer: o.customer,
        reward: o.reward, difficulty: o.difficulty, items: o.items,
        dist: o.dist, phase: 'pickup', stage: '取货中', hint: '先去小卖部取货',
      };
      renderFood();
      if (guideOn && STEPS[gi] && STEPS[gi].adv === 'order') setTimeout(nextStep, 380);
      opts.onAccept && opts.onAccept(o);
    }
    if (act.dataset.act === 'reject' && state.offer) {
      state.offer = null;
      renderFood();
      opts.onReject && opts.onReject();
    }
  });

  // ---------- 地图绘制 ----------
  const mapCv = root.querySelector('#cpMap');
  let mapData = null;

  function drawMap() {
    try { return drawMapInner(); } catch (err) { /* 单帧绘制失败不影响主循环 */ }
  }
  function drawMapInner() {
    const wrap = mapCv.parentElement;
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio, 2);
    mapCv.width = w * dpr; mapCv.height = h * dpr;
    const g = mapCv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    // 背景
    g.fillStyle = '#10161f';
    g.fillRect(0, 0, w, h);
    // 网格
    g.strokeStyle = 'rgba(255,255,255,.045)';
    g.lineWidth = 1;
    for (let x = 0; x < w; x += 22) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }

    if (!mapData) return;
    const { road, route, me, dest, shop } = mapData;
    if (!me) return;
    // 世界坐标 → 地图坐标
    const pad = 16;
    const minX = -100, maxX = 100, minZ = -130, maxZ = 135;
    const sx = (x) => pad + ((x - minX) / (maxX - minX)) * (w - pad * 2);
    // 底部 92px 留给导航卡：不扣掉的话，南边（z 大）的路线和玩家点会被卡片盖住
    const padB = 92;
    const sy = (z) => pad + ((z - minZ) / (maxZ - minZ)) * (h - pad - padB);

    // 主干道
    g.strokeStyle = 'rgba(120,140,170,.30)';
    g.lineWidth = 7;
    g.beginPath(); g.moveTo(sx(0), sy(minZ)); g.lineTo(sx(0), sy(maxZ)); g.stroke();
    // 支路
    g.lineWidth = 3.4;
    for (const b of [62, 18, -22, -68]) {
      g.beginPath(); g.moveTo(sx(0), sy(b)); g.lineTo(sx(-55), sy(b)); g.stroke();
      g.beginPath(); g.moveTo(sx(0), sy(b)); g.lineTo(sx(55), sy(b)); g.stroke();
    }
    // 定位圈
    g.strokeStyle = 'rgba(90,200,250,.22)';
    g.lineWidth = 1;
    g.beginPath(); g.arc(sx(me.x), sy(me.z), 26, 0, Math.PI * 2); g.stroke();

    // 路线
    if (route && route.length > 1) {
      g.strokeStyle = '#5ac8fa';
      g.lineWidth = 4.2;
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.shadowColor = 'rgba(90,200,250,.8)';
      g.shadowBlur = 9;
      g.beginPath();
      route.forEach((p, i) => (i === 0 ? g.moveTo(sx(p.x), sy(p.z)) : g.lineTo(sx(p.x), sy(p.z))));
      g.stroke();
      g.shadowBlur = 0;
    }

    // 小卖部
    if (shop) {
      g.fillStyle = '#ffb63d';
      g.beginPath(); g.arc(sx(shop.x), sy(shop.z), 5, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,182,61,.9)';
      g.font = '9px "PingFang SC",sans-serif';
      g.fillText('小卖部', sx(shop.x) + 8, sy(shop.z) + 3);
    }
    // 目的地
    if (dest) {
      g.fillStyle = '#57e08e';
      g.beginPath(); g.arc(sx(dest.x), sy(dest.z), 6, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(87,224,142,.45)'; g.lineWidth = 2;
      g.beginPath(); g.arc(sx(dest.x), sy(dest.z), 11, 0, Math.PI * 2); g.stroke();
    }
    // 自己
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(sx(me.x), sy(me.z), 4.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#5ac8fa';
    g.beginPath(); g.arc(sx(me.x), sy(me.z), 3, 0, Math.PI * 2); g.fill();
    // 朝向三角
    if (me.yaw !== undefined) {
      const a = me.yaw;
      g.save();
      g.translate(sx(me.x), sy(me.z));
      g.rotate(-a);
      g.fillStyle = '#5ac8fa';
      g.beginPath(); g.moveTo(11, 0); g.lineTo(4, -4.5); g.lineTo(4, 4.5); g.closePath(); g.fill();
      g.restore();
    }
  }

  // ---------- 开局引导 ----------
  const guide = document.createElement('div');
  guide.className = 'cp-guide';
  guide.innerHTML = [
    '<div class="ring" id="cpRing"></div>',
    '<div class="tip" id="cpTip"></div>',
    '<button class="skip" id="cpSkip">跳过引导</button>',
    '<div class="count" id="cpGuideCount"></div>',
  ].join('');
  document.body.appendChild(guide);

  // 引导按"状态变化"推进（比逐个监听点击稳）：
  //   adv: 'screen:xxx' = 切到某个屏；'order' = 接单成功
  const STEPS = [
    { sel: '.cp-lock', text: '点一下<b>屏幕</b>解锁手机', adv: 'screen:home' },
    { sel: '[data-app="food"]', text: '打开 <b>水豚外卖</b>，看新订单', adv: 'screen:food' },
    { sel: '[data-act="accept"]', text: '点 <b>接单</b> 接下这一单', adv: 'order' },
    { sel: '.cp-page.on .bk', text: '点左上角 <b>返回</b> 主屏', adv: 'screen:home' },
    { sel: '[data-app="map"]', text: '打开 <b>校园地图</b>，跟着蓝线走', adv: 'screen:map' },
  ];
  let gi = 0, guideOn = false;

  function placeRing() {
    const st = STEPS[gi];
    if (!st) return;
    const el = document.querySelector(st.sel);
    const ring = document.getElementById('cpRing');
    if (!el || !ring) return;
    const r = el.getBoundingClientRect();
    const pad = 7;
    ring.style.left = (r.left - pad) + 'px';
    ring.style.top = (r.top - pad) + 'px';
    ring.style.width = (r.width + pad * 2) + 'px';
    ring.style.height = (r.height + pad * 2) + 'px';
    document.getElementById('cpTip').innerHTML = st.text;
    document.getElementById('cpGuideCount').textContent = (gi + 1) + ' / ' + STEPS.length;
  }

  function nextStep() {
    gi++;
    if (gi >= STEPS.length) { endGuide(); return; }
    placeRing();
  }

  function endGuide() {
    guideOn = false;
    guide.classList.remove('on');
    opts.onGuideDone && opts.onGuideDone();
  }

  document.getElementById('cpSkip').addEventListener('click', endGuide);

  function startGuide() {
    guideOn = true; gi = 0;
    guide.classList.add('on');
    show('lock');
    placeRing();
    addEventListener('resize', placeRing);
  }



  // ---------- 音乐：WebAudio 现场合成（零音频文件）----------
  let actx = null, seqTimer = null, seqStep = 0, musicPlaying = false;
  const NOTE_SEQ = [523.25, 659.25, 783.99, 659.25, 440.0, 523.25, 659.25, 587.33];
  const BASS_SEQ = [130.81, 130.81, 146.83, 146.83, 110.0, 110.0, 123.47, 123.47];
  const BEAT = 0.33;

  function playOsc(freq, t0, dur, vol, type) {
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type || 'triangle';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(actx.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  function startMusic() {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    musicPlaying = true;
    let next = actx.currentTime + 0.08;
    const tick = () => {
      while (next < actx.currentTime + 0.7) {
        const i = seqStep % NOTE_SEQ.length;
        playOsc(NOTE_SEQ[i], next, BEAT * 0.9, 0.10);
        if (i % 2 === 0) playOsc(BASS_SEQ[i], next, BEAT * 1.4, 0.055, 'sine');
        next += BEAT; seqStep++;
      }
    };
    tick();
    seqTimer = setInterval(tick, 220);
    const btn = root.querySelector('#cpPlay');
    if (btn) btn.textContent = '⏸';
  }

  function stopMusic() {
    musicPlaying = false;
    if (seqTimer) { clearInterval(seqTimer); seqTimer = null; }
    const btn = root.querySelector('#cpPlay');
    if (btn) btn.textContent = '▶';
  }

  root.querySelector('#cpPlay').addEventListener('click', (e) => {
    e.stopPropagation();
    if (musicPlaying) stopMusic(); else startMusic();
  });

  // ---------- 时钟 ----------
  const dateEl = root.querySelector('#cpDate');
  const timeEl = root.querySelector('#cpTime');
  const tmEl = root.querySelector('.cp-status .tm');
  function tick() {
    const d = new Date();
    const t = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    if (timeEl) timeEl.textContent = t;
    if (tmEl) tmEl.textContent = t;
    if (dateEl) dateEl.textContent = (d.getMonth() + 1) + '月' + d.getDate() + '日周' + '日一二三四五六'[d.getDay()];
  }
  tick(); setInterval(tick, 20000);

  // 音乐进度动画
  let musicT = 72;
  setInterval(() => {
    const p = root.querySelector('#cpProg'), n = root.querySelector('#cpNow');
    if (!p || state.screen !== 'music') return;
    musicT = (musicT + 1) % 225;
    p.style.width = (musicT / 225 * 100).toFixed(1) + '%';
    if (n) n.textContent = Math.floor(musicT / 60) + ':' + String(musicT % 60).padStart(2, '0');
  }, 1000);

  // ---------- 对外 API ----------
  return {
    root,
    show,
    startGuide,
    get guideOn() { return guideOn; },
    setOffer(o, o2) {
      state.offer = o;
      const silent = o2 && o2.silent;
      if (!o) { renderFood(); return; }
      // 红点
      const b = root.querySelector('[data-badge="food"]');
      if (b) { b.textContent = '1'; b.classList.add('on'); }
      const tb = document.getElementById('cpToggleBadge');
      if (tb) tb.classList.add('on');
      renderFood();
      if (!silent && !state.order && (state.screen === 'home' || state.screen === 'lock')) show('food');
    },
    setOrder(o) { state.order = o; renderFood(); },
    updateOrder(patch) { if (state.order) { Object.assign(state.order, patch); renderFood(); } },
    setNav(nav) {
      const d = document.getElementById('cpNavD'), s = document.getElementById('cpNavS');
      if (d) d.textContent = Math.round(nav.dist) + ' m';
      if (s) s.textContent = nav.hint || '';
      // 只更新数字，不重建 DOM（否则每帧重建会打断点击）
      const dd = document.getElementById('cpDist');
      if (dd) dd.textContent = Math.round(nav.dist);
    },
    setMap(data) { mapData = data; if (state.screen === 'map') drawMap(); },
    redrawMap: drawMap,
    clearBadge() {
      const b = root.querySelector('[data-badge="food"]');
      if (b) b.classList.remove('on');
      const tb = document.getElementById('cpToggleBadge');
      if (tb) tb.classList.remove('on');
    },
    isOpenApp(id) { return state.screen === id; },
    get hasOffer() { return !!state.offer; },
    get hasOrder() { return !!state.order; },
    get currentOrder() { return state.order; },
  };
}