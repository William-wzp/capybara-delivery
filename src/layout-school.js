// 老校区布局：一条主路自低到高，两侧教学楼/宿舍/食堂/操场，门口小卖部。
// 坐标：X 为「东西」横向，Z 为「南北」纵向（Z 越小海拔越高），Y 向上。
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}


// ---- 小卖部取货玩法：商品池与货架 ----
export const SHOP_ITEMS = [
  { name: '辣条', color: 0xd9483a, attr: 'normal' },
  { name: '干脆面', color: 0xe6c45a, attr: 'normal' },
  { name: '玻璃瓶汽水', color: 0x4fbf8a, attr: 'fragile' },
  { name: '珍珠奶茶', color: 0xc79a6a, attr: 'liquid' },
  { name: '冰棍', color: 0x8fd3e8, attr: 'melt' },
  { name: '桶装泡面', color: 0xe0904a, attr: 'normal' },
  { name: '西瓜', color: 0x4fa860, attr: 'heavy' },
  { name: '鸡蛋', color: 0xf0e2c0, attr: 'fragile' },
];
// 小卖部内的货架布局：3 排货架 + 门口收银台。坐标是「小卖部坐标系」：x 0..14, z 0..8（米）
export const SHOP_W = 14, SHOP_D = 8;
export const SHOP_SHELVES = [
  { x: 2.4, z: 2.2, w: 3.6, d: 0.7, label: '零食区' },
  { x: 6.6, z: 2.2, w: 3.6, d: 0.7, label: '饮料区' },
  { x: 10.8, z: 2.2, w: 3.6, d: 0.7, label: '泡面区' },
  { x: 2.4, z: 5.4, w: 3.6, d: 0.7, label: '零食区' },
  { x: 6.6, z: 5.4, w: 3.6, d: 0.7, label: '生鲜区' },
  { x: 10.8, z: 5.4, w: 3.6, d: 0.7, label: '冷藏区' },
];

// 地形高度：从校门口（z 大）到山顶（z 小）缓缓抬升，共 26 米，两段坡
export function heightAt(x, z) {
  const t = Math.max(0, Math.min(1, (120 - z) / 240)); // z=120 门口 → 0；z=-120 山顶 → 1
  const base = 26 * t * t * (3 - 2 * t);               // 平滑起坡，中间陡、两头缓
  const side = 1.6 * Math.sin(x / 34);                  // 横向微起伏，路面不会绝对平
  return base + side;
}

const DORMS = ['一舍', '二舍', '三舍', '四舍', '五舍'];
const TEACH = ['明德楼', '格物楼', '致远楼', '求是楼'];

export function buildSchool(seed = 11) {
  const rand = mulberry32(seed);
  const buildings = [];
  const trees = [];
  const spots = [];
  const poles = [];   // 电线杆
  const walls = [];   // 围墙段

  // 主路：宽 11 米，沿 Z 轴；两侧各有 2.5m 人行道
  const ROAD_HALF = 5.5;
  const road = { x: 0, halfW: ROAD_HALF, z0: -125, z1: 130 };

  // 侧向支路（到各楼门口）
  const branches = [
    { z: 62, len: 52 }, { z: 18, len: 46 }, { z: -22, len: 48 }, { z: -68, len: 44 },
  ];

  function addBuilding(name, x, z, w, d, h, kind, color) {
    const y = heightAt(x, z);
    buildings.push({ name, x, z, w, d, h, y, kind, color });
  }

  // ---- 教学区（东侧）/ 宿舍区（西侧）----
  addBuilding('明德楼', 30, 52, 26, 15, 18, 'teach', 0xc8b39c);
  addBuilding('格物楼', 29, 8, 24, 14, 16, 'teach', 0xb9c2c7);
  addBuilding('致远楼', -31, 44, 24, 14, 17, 'teach', 0xc4b0a2);
  addBuilding('求是楼', -30, 4, 22, 13, 15, 'teach', 0xcbbdb0);

  // 宿舍楼：一排，5 层，带晾衣杆
  for (let i = 0; i < 5; i++) {
    addBuilding(DORMS[i], -31 + (i % 2 === 0 ? 0 : 26), -30 - i * 18, 22, 12, 16, 'dorm', 0xd6c4ae);
  }

  // 食堂
  addBuilding('第二食堂', 32, -46, 28, 20, 10, 'canteen', 0xc9b7a0);

  // 图书馆 / 山顶小楼
  addBuilding('图书馆', 0, -104, 34, 20, 14, 'lib', 0xc0b6ab);

  // ---- 校门口小卖部（取货点）----
  addBuilding('小卖部', 12, 118, 14, 8, 4.5, 'shop', 0xbfae96);

  // ---- 操场（西侧平地，海拔取平均）----
  const field = { x: -62, z: 82, w: 50, d: 36, y: heightAt(-62, 82) };

  // ---- 行道树：主路两侧 ----
  for (let z = -112; z <= 122; z += 9) {
    const jitter = (rand() - 0.5) * 2;
    trees.push({ x: -ROAD_HALF - 3.0 + jitter, z, s: 0.78 + rand() * 0.3, y: heightAt(-ROAD_HALF - 3.0, z) });
    trees.push({ x: ROAD_HALF + 3.0 + jitter, z: z + 5.5, s: 0.78 + rand() * 0.3, y: heightAt(ROAD_HALF + 3.0, z) });
  }
  // 楼间零散树
  for (let i = 0; i < 26; i++) {
    const x = (rand() - 0.5) * 190, z = (rand() - 0.5) * 230;
    if (Math.abs(x) < 9) continue;
    trees.push({ x, z, s: 0.8 + rand() * 0.7, y: heightAt(x, z) });
  }

  // ---- 电线杆：主路一侧，间距 34 米 ----
  for (let z = -108; z <= 122; z += 34) {
    poles.push({ x: ROAD_HALF + 6.5, z, y: heightAt(ROAD_HALF + 6.5, z) });
  }

  // ---- 投递点：宿舍门口 / 教学楼 / 食堂 / 操场看台 ----
  const mk = (x, z, name, who, kind) => spots.push({ x, z, y: heightAt(x, z), name, who, kind });
  mk(-31, -20, '一舍 103', '老王', 'dorm');
  mk(-20, -40, '二舍 207', '小林', 'dorm');
  mk(-31, -58, '三舍 312', '阿杰', 'dorm');
  mk(-20, -82, '四舍 405', '胖虎', 'dorm');
  mk(30, 60, '明德楼 201', '张老师', 'teach');
  mk(29, 16, '格物楼 305', '李老师', 'teach');
  mk(-31, 52, '致远楼 108', '学生会', 'teach');
  mk(32, -46, '第二食堂', '食堂阿姨', 'canteen');
  mk(-58, 92, '操场看台', '体育老师', 'field');
  mk(0, -96, '图书馆自习区', '考研党', 'lib');
  mk(12, 112, '校门口', '保安大叔', 'gate');

  // ---- 围墙：沿地形起伏 ----
  for (let z = -125; z <= 130; z += 10) {
    walls.push({ x: -97, z, y: heightAt(-97, z) });
    walls.push({ x: 97, z, y: heightAt(97, z) });
  }

  // 车头朝 -Z（上坡方向）：本地 +X 为车头，yaw=PI/2 → 世界方向 (0,0,-1)
  const spawn = { x: 0, z: 108, yaw: Math.PI / 2 };
  return {
    kind: 'school', seed, buildings, trees, spots, poles, walls, field, road, branches,
    heightAt, spawn, half: 100, roads: [-3, 0, 3],
    bounds: { x0: -100, x1: 100, z0: -127, z1: 132 },
  };
}
