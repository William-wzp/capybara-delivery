// 结算弹窗：四项得分 + 连击 + 顾客评论。纯 DOM。
const COMMENTS = {
  perfect: ['一件没少，兄弟你稳。', '全都到了，好评！', '一点没洒，你是不是练过。', '整整齐齐，我给满分。'],
  fast: ['我刚点下单你就到了，你是不是住我楼下。', '快得离谱，我还以为看错了。', '这速度，建议直接进校队。'],
  streak: ['又是你？！你根本停不下来。', '连着几单都这样，你是劳模吧。'],
  some: ['到了，但我的{lost}呢？', '大部分到了，少了点东西……', '还行，就是有点磕碰。'],
  many: ['你这是送外卖还是撒花？', '一半在路上，一半在我手上。'],
  none: ['我啥也没收到啊。', '这一单就当没点过。'],
};

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

export function createResultModal() {
  const wrap = document.createElement('div');
  wrap.id = 'resultModal';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:70;display:none;align-items:center;justify-content:center;background:rgba(6,9,13,.72);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);';
  wrap.innerHTML = '<div id="resultCard" style="width:min(380px,88vw);border-radius:20px;padding:24px 24px 20px;background:linear-gradient(170deg,#20242e,#14171d);border:1px solid rgba(255,255,255,.13);color:#f2eee4;font-family:\'PingFang SC\',\'Microsoft YaHei\',system-ui,sans-serif;box-shadow:0 30px 70px rgba(0,0,0,.55)">' +
    '<div id="rsTitle" style="font-size:22px;font-weight:800;letter-spacing:.5px"></div>' +
    '<div id="rsSub" style="font-size:12px;color:#b9b3a5;margin-top:4px"></div>' +
    '<div id="rsRows" style="margin-top:16px;display:flex;flex-direction:column;gap:8px"></div>' +
    '<div id="rsComment" style="margin-top:16px;padding:11px 13px;border-radius:11px;background:rgba(255,255,255,.06);font-size:13px;line-height:1.6;color:#ffe6b0"></div>' +
    '<div id="rsTotal" style="margin-top:14px;display:flex;justify-content:space-between;align-items:baseline;border-top:1px solid rgba(255,255,255,.1);padding-top:13px">' +
    '<span style="font-size:13px;color:#b9b3a5">合计</span><span id="rsMoney" style="font-size:28px;font-weight:800;color:#ffd166;font-variant-numeric:tabular-nums"></span></div>' +
    '<button id="rsBtn" style="margin-top:18px;width:100%;height:46px;border:0;border-radius:12px;background:linear-gradient(180deg,#ffd166,#ffb63d);color:#2a1e05;font-size:15px;font-weight:800;font-family:inherit;cursor:pointer">收下，继续接单</button>' +
    '</div>';
  document.body.appendChild(wrap);
  const $ = (id) => wrap.querySelector('#' + id);
  let onClose = null;
  $('rsBtn').addEventListener('click', () => { wrap.style.display = 'none'; onClose && onClose(); });

  function show(res) {
    // res: {intact,total,used,base,perfect,timeBonus,reward,combo,comboMul,order}
    $('rsTitle').textContent = res.intact === res.total ? '整单送达！' : '送到了';
    $('rsSub').textContent = (res.order && res.order.destName || '') + ' · 用时 ' + (res.used || 0).toFixed(0) + ' 秒';
    const rows = [
      ['基础运费', res.base || 0],
      ['全送达奖励', res.perfect || 0],
      ['按时送达', res.timeBonus || 0],
    ];
    if (res.combo > 1) rows.push(['连击 ×' + res.comboMul, res.reward - (res.base + res.perfect + res.timeBonus)]);
    $('rsRows').innerHTML = rows.map(([k, v]) => '<div style="display:flex;justify-content:space-between;font-size:13.5px"><span style="color:#b9b3a5">' + k + '</span><span style="font-variant-numeric:tabular-nums;color:' + (v >= 0 ? '#f2eee4' : '#ff8a7a') + '">' + (v >= 0 ? '+' : '') + v + '</span></div>').join('');

    const lost = (res.total || 0) - (res.intact || 0);
    let c;
    if (lost === 0) c = pick(COMMENTS.perfect);
    else if (lost >= (res.total || 1) * 0.5) c = pick(COMMENTS.many);
    else if (lost > 0) c = pick(COMMENTS.some).replace('{lost}', '东西');
    else c = pick(COMMENTS.none);
    if (res.combo >= 3) c = pick(COMMENTS.streak);
    if (res.used && res.used < (res.par || 999) * 0.55 && lost === 0) c = pick(COMMENTS.fast);
    $('rsComment').textContent = '「' + c + '」';

    $('rsMoney').textContent = '+' + (res.reward || 0);
    wrap.style.display = 'flex';
  }
  function hide() { wrap.style.display = 'none'; }
  return { show, hide, get isOpen() { return wrap.style.display === 'flex'; }, onClose: (fn) => { onClose = fn; } };
}
