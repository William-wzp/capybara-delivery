// 渲染层：three.js。只负责"把 sim 的状态画出来"，不含任何玩法逻辑。
import * as THREE from 'three';
import { CH, RACK, RACK_TOP, WHEEL, CRATE } from './sim.js';

const PALETTE = [0xf2b07a, 0xa8cf8f, 0x9cc0dd, 0xf3d072, 0xf6c6ac, 0xc3b0e0, 0xb2ddcf, 0xefa4a4];
const TREE_GREENS = [0x6fae5f, 0x7fbc6a, 0x5f9e55, 0x8cc476];

function noiseTexture(size, base, spread, alpha = 255) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const n = (Math.random() - 0.5) * spread;
    img.data[i * 4] = Math.max(0, Math.min(255, base[0] + n));
    img.data[i * 4 + 1] = Math.max(0, Math.min(255, base[1] + n));
    img.data[i * 4 + 2] = Math.max(0, Math.min(255, base[2] + n));
    img.data[i * 4 + 3] = alpha;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function windowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#e8e2d6';
  g.fillRect(0, 0, 128, 128);
  const cols = 3, rows = 6;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const lit = Math.random() < 0.25;
      g.fillStyle = lit ? '#ffe9a8' : '#7b93a8';
      g.fillRect(10 + x * 40, 6 + y * 20, 26, 13);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function labelSprite(text, sub) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 192;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(24,26,32,0.86)';
  const r = 28;
  g.beginPath();
  g.moveTo(r, 20); g.lineTo(512 - r, 20); g.quadraticCurveTo(512 - 4, 20, 512 - 4, 20 + r);
  g.lineTo(512 - 4, 168 - r); g.quadraticCurveTo(512 - 4, 168, 512 - r, 168);
  g.lineTo(r, 168); g.quadraticCurveTo(4, 168, 4, 168 - r);
  g.lineTo(4, 20 + r); g.quadraticCurveTo(4, 20, r, 20);
  g.fill();
  g.fillStyle = '#ffd98a';
  g.font = 'bold 54px "PingFang SC","Microsoft YaHei",system-ui,sans-serif';
  g.textAlign = 'center';
  g.fillText(text, 256, 92);
  g.fillStyle = '#cfd6e4';
  g.font = '38px "PingFang SC","Microsoft YaHei",system-ui,sans-serif';
  g.fillText(sub, 256, 142);
  const t = new THREE.CanvasTexture(c);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.scale.set(6, 2.25, 1);
  return s;
}

export function createRenderer(container, layout, sim) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const skyTop = new THREE.Color(0x7fc4e8);
  const skyBot = new THREE.Color(0xfde3c4);
  scene.fog = new THREE.Fog(0xdcecf5, 70, 210);

  // 天空：一个反面球 + 顶点色渐变
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(600, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { top: { value: skyTop }, bottom: { value: skyBot } },
      vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying float h; void main(){ gl_FragColor = vec4(mix(bottom, top, smoothstep(-0.05, 0.6, h)), 1.0); }',
    })
  );
  scene.add(sky);

  scene.add(new THREE.HemisphereLight(0xcfe9ff, 0xa89a7c, 1.25));
  const sun = new THREE.DirectionalLight(0xfff2d0, 1.45);
  sun.position.set(60, 90, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 260;
  scene.add(sun, sun.target);

  // ---- 地面 ----
  const groundTex = noiseTexture(128, [108, 142, 82], 30);
  groundTex.repeat.set(60, 60);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(layout.half * 2 + 80, layout.half * 2 + 80),
    new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // ---- 道路 ----
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x4a4f57, roughness: 0.95 });
  const lineMat = new THREE.MeshStandardMaterial({ color: 0xf0e6c8, roughness: 0.8 });
  const R = layout.ROAD, HALF = layout.half;
  const roadGeo = new THREE.PlaneGeometry(HALF * 2, R);
  const roadGeoZ = new THREE.PlaneGeometry(R, HALF * 2);
  for (const r of layout.roads) {
    const a = new THREE.Mesh(roadGeo, roadMat);
    a.rotation.x = -Math.PI / 2; a.position.set(0, 0.02, r); a.receiveShadow = true; scene.add(a);
    const b = new THREE.Mesh(roadGeoZ, roadMat);
    b.rotation.x = -Math.PI / 2; b.position.set(r, 0.021, 0); b.receiveShadow = true; scene.add(b);
  }
  // 斑马线 + 中线
  const dashGeo = new THREE.PlaneGeometry(1.6, 0.22);
  const dashes = [];
  for (const r of layout.roads) {
    for (let x = -HALF; x < HALF; x += 5) dashes.push([x, 0.03, r, 0]);
    for (let z = -HALF; z < HALF; z += 5) dashes.push([r, 0.03, z, Math.PI / 2]);
  }
  const dashMesh = new THREE.InstancedMesh(dashGeo, lineMat, dashes.length);
  const dummy = new THREE.Object3D();
  dashes.forEach(([x, y, z, ry], i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(-Math.PI / 2, 0, ry);
    dummy.updateMatrix();
    dashMesh.setMatrixAt(i, dummy.matrix);
  });
  dashMesh.instanceMatrix.needsUpdate = true;
  scene.add(dashMesh);

  // ---- 人行道 ----
  const sideMat = new THREE.MeshStandardMaterial({ color: 0xa8a396, roughness: 1 });
  const sideGeo = new THREE.BoxGeometry(1, 0.14, 1);
  const SW = 3.2; // 人行道宽度
  const sidewalk = new THREE.InstancedMesh(sideGeo, sideMat, layout.blocks.length * 4);
  sidewalk.receiveShadow = true;
  let swi = 0;
  layout.blocks.forEach((b) => {
    const half = b.size / 2;
    const strips = [
      { x: b.x, z: b.z - half + SW / 2, w: b.size, d: SW },
      { x: b.x, z: b.z + half - SW / 2, w: b.size, d: SW },
      { x: b.x - half + SW / 2, z: b.z, w: SW, d: b.size - SW * 2 },
      { x: b.x + half - SW / 2, z: b.z, w: SW, d: b.size - SW * 2 },
    ];
    for (const st of strips) {
      dummy.position.set(st.x, 0.07, st.z);
      dummy.scale.set(st.w, 1, st.d);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      sidewalk.setMatrixAt(swi++, dummy.matrix);
    }
  });
  sidewalk.instanceMatrix.needsUpdate = true;
  scene.add(sidewalk);

  // ---- 建筑 ----
  const winTex = windowTexture();
  const bMat = new THREE.MeshStandardMaterial({ map: winTex, roughness: 0.85, vertexColors: false });
  const bGeo = new THREE.BoxGeometry(1, 1, 1);
  const bMesh = new THREE.InstancedMesh(bGeo, bMat, layout.buildings.length);
  bMesh.castShadow = false; bMesh.receiveShadow = true;
  const col = new THREE.Color();
  layout.buildings.forEach((b, i) => {
    dummy.position.set(b.x, b.h / 2, b.z);
    dummy.scale.set(b.w, b.h, b.d);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    bMesh.setMatrixAt(i, dummy.matrix);
    bMesh.setColorAt(i, col.setHex(b.color));
  });
  bMesh.instanceMatrix.needsUpdate = true;
  if (bMesh.instanceColor) bMesh.instanceColor.needsUpdate = true;
  scene.add(bMesh);
  // 屋顶压边
  const capMat = new THREE.MeshStandardMaterial({ color: 0xb9a894, roughness: 1 });
  const capMesh = new THREE.InstancedMesh(bGeo, capMat, layout.buildings.length);
  layout.buildings.forEach((b, i) => {
    dummy.position.set(b.x, b.h + 0.18, b.z);
    dummy.scale.set(b.w + 0.5, 0.36, b.d + 0.5);
    dummy.updateMatrix();
    capMesh.setMatrixAt(i, dummy.matrix);
  });
  capMesh.instanceMatrix.needsUpdate = true;
  scene.add(capMesh);

  // ---- 树 ----
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.22, 2.2, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a6242, roughness: 1 });
  const leafGeo = new THREE.IcosahedronGeometry(1.15, 0);
  const leafMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, layout.trees.length);
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, layout.trees.length * 2);
  trunks.castShadow = leaves.castShadow = true;
  let li = 0;
  layout.trees.forEach((t, i) => {
    dummy.position.set(t.x, 1.1 * t.s, t.z);
    dummy.scale.set(t.s, t.s, t.s); dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
    for (let k = 0; k < 2; k++) {
      dummy.position.set(t.x + (k ? 0.4 : -0.3) * t.s, (2.6 + k * 0.9) * t.s, t.z + (k ? -0.3 : 0.2) * t.s);
      const s = (1 - k * 0.22) * t.s;
      dummy.scale.set(s, s, s);
      dummy.rotation.set(k, k * 2, 0);
      dummy.updateMatrix();
      leaves.setMatrixAt(li, dummy.matrix);
      leaves.setColorAt(li, col.setHex(TREE_GREENS[(i + k) % TREE_GREENS.length]));
      li++;
    }
  });
  trunks.instanceMatrix.needsUpdate = true;
  leaves.instanceMatrix.needsUpdate = true;
  if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  scene.add(trunks, leaves);

  // ---- 外卖车 ----
  const bike = new THREE.Group();
  scene.add(bike);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe5533f, roughness: 0.55 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2c2f36, roughness: 0.8 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xf2e6cf, roughness: 0.7 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xa9b2bd, roughness: 0.35, metalness: 0.7 });

  // 踏板：窄而长
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.11, 0.26), bodyMat);
  deck.position.y = 0.0; deck.castShadow = true; bike.add(deck);
  // 车头整流罩（斜的）
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.26), bodyMat);
  cowl.position.set(0.56, 0.2, 0); cowl.rotation.z = 0.16; cowl.castShadow = true; bike.add(cowl);
  // 前挡泥板 + 车灯
  const fender = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 12, 1, true, 0, Math.PI), bodyMat);
  fender.rotation.set(Math.PI / 2, 0, 0); fender.position.set(0.62, 0.0, 0); bike.add(fender);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffe08a, emissiveIntensity: 1.2 }));
  lamp.position.set(0.73, 0.19, 0); bike.add(lamp);
  // 座垫
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 0.26), darkMat);
  seat.position.set(-0.14, 0.12, 0); bike.add(seat);
  // 后挡泥板
  const rearFender = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 12, 1, true, 0, Math.PI), bodyMat);
  rearFender.rotation.set(Math.PI / 2, 0, 0); rearFender.position.set(-0.62, 0.0, 0); bike.add(rearFender);
  // 尾灯
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 0.16), new THREE.MeshStandardMaterial({ color: 0xff5544, emissive: 0xaa2211, emissiveIntensity: 0.9 }));
  tail.position.set(-0.79, 0.16, 0); bike.add(tail);

  // 车头立杆 + 把手
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.85, 8), metalMat);
  stem.position.set(0.62, 0.5, 0); stem.rotation.z = -0.22; stem.castShadow = true; bike.add(stem);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.66, 8), darkMat);
  bar.position.set(0.72, 0.9, 0); bar.rotation.x = Math.PI / 2; bar.castShadow = true; bike.add(bar);

  // 后货架
  const rackTop = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.62), darkMat);
  rackTop.position.set(-0.72, 0.3, 0); rackTop.castShadow = true; bike.add(rackTop);
  // 货架四角护栏，视觉上"兜住"最底下一箱
  for (const [dx, dz] of [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(dx ? 0.03 : 0.6, 0.1, dz ? 0.03 : 0.6), metalMat);
    bar.position.set(-0.72 + dx, 0.345, dz);
    bike.add(bar);
  }
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.1), darkMat);
  arm.position.set(-0.4, 0.24, 0); bike.add(arm);

  // 骑手（水豚）
  const rider = new THREE.Group();
  rider.position.set(0.02, 0.08, 0);
  bike.add(rider);
  const furMat = new THREE.MeshStandardMaterial({ color: 0xdcbf9a, roughness: 1 });
  const faceMat = new THREE.MeshStandardMaterial({ color: 0xc9a97f, roughness: 1 });
  // 躯干（前倾坐姿）
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.26, 4, 12), furMat);
  torso.position.set(0.02, 0.44, 0); torso.rotation.z = -0.18; torso.castShadow = true; rider.add(torso);
  // 头（水豚的方头 + 长吻）
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.23, 0.25), furMat);
  head.position.set(0.06, 0.72, 0); head.rotation.z = -0.1; head.castShadow = true; rider.add(head);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.15, 0.2), faceMat);
  snout.position.set(0.19, 0.68, 0); rider.add(snout);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.12), new THREE.MeshStandardMaterial({ color: 0x6b5844 }));
  nose.position.set(0.27, 0.7, 0); rider.add(nose);
  // 眼睛
  for (const dz of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshStandardMaterial({ color: 0x2a2118 }));
    eye.position.set(0.13, 0.77, dz * 0.1); rider.add(eye);
    // 小耳朵
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.04), faceMat);
    ear.position.set(-0.02, 0.855, dz * 0.09); rider.add(ear);
    // 手臂伸向车把
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.3, 3, 8), furMat);
    arm.position.set(0.2, 0.52, dz * 0.15);
    arm.rotation.z = -0.95; arm.rotation.x = dz * 0.12;
    arm.castShadow = true; rider.add(arm);
    // 腿
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.22, 3, 8), furMat);
    leg.position.set(0.06, 0.24, dz * 0.12); leg.rotation.z = 0.35; rider.add(leg);
  }
  // 外卖箱体彩（背后的小旗子）
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.2), new THREE.MeshStandardMaterial({ color: 0xffd166, side: THREE.DoubleSide }));
  flag.position.set(-0.1, 0.36, -0.16); flag.rotation.y = 0.5; rider.add(flag);

  // 车轮（跟着物理走）
  // 物理是 4 轮，但视觉上只画前后各一个轮子，读起来才像小电驴
  const wheelGroup = [];
  for (let i = 0; i < 2; i++) {
    const g = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(WHEEL.r, WHEEL.r, 0.14, 16), darkMat);
    tire.rotation.x = Math.PI / 2; tire.castShadow = true; g.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.15, 10), metalMat);
    hub.rotation.x = Math.PI / 2; g.add(hub);
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.02), metalMat);
    g.add(spoke);
    scene.add(g);
    wheelGroup.push(g);
  }

  // 货箱（跟随货塔模型，用 InstancedMesh 一次性画）
  const crateTex = noiseTexture(64, [212, 168, 108], 22);
  crateTex.repeat.set(1, 1);
  const crateGeo = new THREE.BoxGeometry(0.3, 0.28, 0.3);
  const CS = 0.28;
  const crateMat = new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.85, emissive: 0x332211, emissiveIntensity: 0.55 });
  const crateMesh = new THREE.InstancedMesh(crateGeo, crateMat, 12);
  crateMesh.castShadow = true;
  crateMesh.count = 0;
  // 关键：InstancedMesh 的包围球按当前 count 计算，count 会每帧变，
  // 不关掉视锥剔除的话，货箱会因为在原点算出的旧包围球而被整批剔除（画面里看不到货）。
  crateMesh.frustumCulled = false;
  scene.add(crateMesh);
  const crateCol = new THREE.Color();
  const CRATE_COLORS = [0xffb173, 0xffe08a, 0xa9ec8c, 0xff9db2];

  // 掉落的货箱（物理飞行 + 淡出）
  const fallen = [];
  const fallenGeo = new THREE.BoxGeometry(0.3, 0.28, 0.3);
  function spawnFallen(worldPos, vel, colorIdx) {
    const mesh = new THREE.Mesh(fallenGeo, new THREE.MeshStandardMaterial({ map: crateTex, color: CRATE_COLORS[colorIdx % 4], roughness: 0.9, transparent: true }));
    mesh.position.copy(worldPos);
    mesh.castShadow = true;
    scene.add(mesh);
    fallen.push({ mesh, vel, life: 3.2, spin: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9) });
  }

  // ---- 目的地标记 ----
  const marker = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.5, 3.4, 40),
    new THREE.MeshBasicMaterial({ color: 0x57e08e, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(2.9, 2.9, 26, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x57e08e, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false })
  );
  beam.position.y = 13;
  marker.add(ring, beam);
  const label = labelSprite('目的地', '客户');
  label.position.y = 4.2;
  marker.add(label);
  scene.add(marker);

  // ---- 镜头 ----
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 700);
  const camPos = new THREE.Vector3();
  const _m4 = new THREE.Matrix4();
  const _stack = new THREE.Object3D();
  const _wv = new THREE.Vector3();
  const _chassis = new THREE.Matrix4();
  const _v3 = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let camYaw = 0;
  const tmp = new THREE.Vector3();

  function update(dt, info) {
    const p = info.pos, q = info.rot;

    // 车身
    bike.position.set(p.x, p.y, p.z);
    bike.quaternion.set(q.x, q.y, q.z, q.w);

    // 车轮：位置来自物理，转速来自 wheelRotation
    const qq = new THREE.Quaternion(q.x, q.y, q.z, q.w);
    // 前轮取物理轮 0/1 的平均，后轮取 2/3 的平均，视觉上居中成一条线
    const wf0 = sim.wheel(0), wf1 = sim.wheel(1), wr0 = sim.wheel(2), wr1 = sim.wheel(3);
    const pairs = [
      { x: WHEEL.base, susp: (wf0.susp + wf1.susp) / 2, rot: wf0.rot, steer: wf0.steer },
      { x: -WHEEL.base, susp: (wr0.susp + wr1.susp) / 2, rot: wr0.rot, steer: 0 },
    ];
    pairs.forEach((w, i) => {
      const local = _wv.set(w.x, WHEEL.y - w.susp, 0).applyQuaternion(qq);
      wheelGroup[i].position.set(p.x + local.x, p.y + local.y, p.z + local.z);
      wheelGroup[i].quaternion.copy(qq);
      wheelGroup[i].rotateY(w.steer);
      wheelGroup[i].rotateZ(w.rot);
    });

    // 货塔：整摞挂在后货架上，绕货架根节点倾斜
    const T = info.tiltX !== undefined ? { x: info.tiltX, z: info.tiltZ } : { x: 0, z: 0 };
    const n = info.count;
    crateMesh.count = n;
    const stack = _stack;
    stack.position.set(-0.72, 0.325, 0);
    stack.rotation.set(T.z, 0, -T.x);
    stack.updateMatrix();
    _chassis.makeTranslation(p.x, p.y, p.z);
    _chassis.multiply(new THREE.Matrix4().makeRotationFromQuaternion(qq));
    for (let i = 0; i < n; i++) {
      _m4.makeTranslation(0, CS / 2 + i * CS, 0);
      _m4.premultiply(stack.matrix);
      _m4.premultiply(_chassis);
      crateMesh.setMatrixAt(i, _m4);
      crateMesh.setColorAt(i, crateCol.setHex(CRATE_COLORS[i % 4]));
    }
    crateMesh.instanceMatrix.needsUpdate = true;
    if (crateMesh.instanceColor) crateMesh.instanceColor.needsUpdate = true;

    // 掉落的箱子
    for (let i = fallen.length - 1; i >= 0; i--) {
      const f = fallen[i];
      f.vel.y -= 22 * dt;
      f.mesh.position.addScaledVector(f.vel, dt);
      if (f.mesh.position.y < CRATE / 2) { f.mesh.position.y = CRATE / 2; f.vel.multiplyScalar(0.35); f.vel.y = Math.abs(f.vel.y) * 0.3; }
      f.mesh.rotation.x += f.spin.x * dt;
      f.mesh.rotation.y += f.spin.y * dt;
      f.mesh.rotation.z += f.spin.z * dt;
      f.life -= dt;
      if (f.life < 0.5) f.mesh.material.opacity = Math.max(0, f.life / 0.5);
      if (f.life <= 0) { scene.remove(f.mesh); f.mesh.material.dispose(); fallen.splice(i, 1); }
    }

    // 目的地标记
    if (info.order) {
      const d = info.order.dest;
      marker.position.set(d.x, 0, d.z);
      marker.visible = true;
      label.material.opacity = 1;
      const dist = info.dist;
      ring.scale.setScalar(1 + Math.sin(performance.now() / 320) * 0.05);
      // 并为远距离做一次淡出，避免远处糊成一大片
      const fade = THREE.MathUtils.clamp(1 - (dist - 90) / 60, 0.15, 1);
      ring.material.opacity = 0.85 * fade;
      beam.material.opacity = 0.13 * fade;
    } else marker.visible = false;

    // 镜头：第三人称跟随，带速度感
    const speedN = Math.min(Math.abs(info.speed) / 14, 1);
    const yaw = Math.atan2(q.y, q.w) * 2;
    camYaw += angleDelta(camYaw, yaw) * Math.min(1, dt * 5.5);
    const back = 3.5 + speedN * 0.85;
    const height = 2.15 + speedN * 0.25;
    const lateral = 0.95; // 过肩：镜头略偏车身右侧，货箱（在车尾左侧）才露得出来
    const cy = Math.cos(camYaw), sy = Math.sin(camYaw);
    // 车体本地坐标 (-back, height, +lateral) 转到世界
    camPos.set(
      p.x - cy * back - sy * lateral,
      p.y + height,
      p.z + sy * back - cy * lateral
    );
    camera.position.lerp(camPos, Math.min(1, dt * 8));
    camLook.set(
      p.x + cy * 2.4 + sy * 0.35,
      p.y + 0.75,
      p.z - sy * 2.4 + cy * 0.35
    );
    camera.lookAt(camLook);
    camera.fov = 60 + speedN * 11;
    camera.updateProjectionMatrix();

    // 阴影相机跟着车走
    sun.position.set(p.x + 60, 90, p.z + 40);
    sun.target.position.set(p.x, 0, p.z);
    sun.target.updateMatrixWorld();

    // 天空跟着相机，避免走到边上露馅
    sky.position.set(camera.position.x, 0, camera.position.z);

    renderer.render(scene, camera);
  }

  function angleDelta(from, to) {
    let d = to - from;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  return { update, spawnFallen, camera, scene, renderer, bike };
}