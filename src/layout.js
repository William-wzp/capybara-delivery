// 城市布局：纯数据、带种子的程序化生成。物理层和渲染层共用这一份数据。
// 坐标约定：X/Z 为地面，Y 向上，单位米。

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

const STREETS_X = ['梧桐路', '樱桃街', '芒果大道', '椰林路', '柠檬巷'];
const STREETS_Z = ['西瓜街', '葡萄路', '菠萝大街', '荔枝路', '橘子巷'];
const CUSTOMERS = ['阿豚', '豚豚小姐', '老卡', '水豚爷爷', '小咕', '团团', '豆豆', '泡泡', '毛球', '卡皮', '芝麻', '饭团'];

export function buildLayout(seed = 7) {
  const rand = mulberry32(seed);
  const BLOCKS = 4;          // 每个方向 4 个街区
  const BLOCK = 30;          // 街区边长
  const ROAD = 12;           // 道路宽度
  const PITCH = BLOCK + ROAD;
  const half = (BLOCKS * BLOCK + (BLOCKS + 1) * ROAD) / 2; // 90

  const roads = [];          // 道路中心线坐标（X、Z 方向各一组）
  for (let i = 0; i <= BLOCKS; i++) roads.push(-half + ROAD / 2 + i * PITCH);

  const blocks = [];
  const buildings = [];
  const trees = [];
  const spots = [];
  const palette = [0xf4b183, 0xa9d18e, 0x9dc3e6, 0xffd966, 0xf8cbad, 0xc9b6e4, 0xb4e0d4, 0xf6a5a5];

  for (let bx = 0; bx < BLOCKS; bx++) {
    for (let bz = 0; bz < BLOCKS; bz++) {
      const cx = -half + ROAD + BLOCK / 2 + bx * PITCH;
      const cz = -half + ROAD + BLOCK / 2 + bz * PITCH;
      const park = rand() < 0.18 && !(bx === 1 && bz === 1);
      blocks.push({ x: cx, z: cz, size: BLOCK, park });

      if (park) {
        for (let k = 0; k < 9; k++) {
          trees.push({ x: cx + (rand() - 0.5) * (BLOCK - 6), z: cz + (rand() - 0.5) * (BLOCK - 6), s: 0.8 + rand() * 0.6 });
        }
      } else {
        // 2x2 个地块，每块一栋楼（偶尔空出来种树）
        const lot = (BLOCK - 4) / 2;
        for (let lx = 0; lx < 2; lx++) {
          for (let lz = 0; lz < 2; lz++) {
            const ox = cx - BLOCK / 2 + 2 + lot * lx + lot / 2;
            const oz = cz - BLOCK / 2 + 2 + lot * lz + lot / 2;
            if (rand() < 0.12) {
              trees.push({ x: ox, z: oz, s: 1 + rand() * 0.5 });
              continue;
            }
            const w = lot - 1.5 - rand() * 2.5;
            const d = lot - 1.5 - rand() * 2.5;
            const h = 5 + Math.floor(rand() * 6) * 3; // 5~20m，按层高 3m 取整
            buildings.push({ x: ox, z: oz, w, d, h, color: palette[Math.floor(rand() * palette.length)] });
          }
        }
      }

      // 每个街区四条边各一个投递点，放在路面上、离路沿 2.5m
      const edge = BLOCK / 2 + 2.5;
      const sx = STREETS_X[bx + (bz % 2)] || STREETS_X[bx];
      const sz = STREETS_Z[bz + (bx % 2)] || STREETS_Z[bz];
      const num = () => 1 + Math.floor(rand() * 98);
      const who = () => CUSTOMERS[Math.floor(rand() * CUSTOMERS.length)];
      spots.push({ x: cx + edge, z: cz, name: sz + ' ' + num() + ' 号', who: who() });
      spots.push({ x: cx - edge, z: cz, name: sz + ' ' + num() + ' 号', who: who() });
      spots.push({ x: cx, z: cz + edge, name: sx + ' ' + num() + ' 号', who: who() });
      spots.push({ x: cx, z: cz - edge, name: sx + ' ' + num() + ' 号', who: who() });
    }
  }

  // 出生点：中心十字路口，车头朝 +X
  const spawn = { x: roads[2] - 10, z: roads[2], yaw: 0 };
  return { half, roads, ROAD, BLOCK, blocks, buildings, trees, spots, spawn };
}