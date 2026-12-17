// 老校区渲染样张：黄昏粉紫调，灰白老楼，梧桐，电线杆，山顶起伏
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CAPY_GLB_B64 } from './assets/capy.js';
import { PROPS_GLB_B64 } from './assets/props.js';
import { heightAt } from './layout-school.js';

const COL = {
  skyTop: 0x4a4a8e, skyMid: 0x8a6fb0, skyLow: 0xe08fa0, skyHorizon: 0xffc096,
  grass: 0x46543a, grassDry: 0x5a5b3e, asphalt: 0x4e4b50, curb: 0x8e8880,
  wallGrey: 0xc7c0b1, windowDark: 0x2b3140, windowLit: 0xffc98a,
  treeDark: 0x2b3d21, treeMid: 0x39522a, treeLight: 0x4a6730,
  trunk: 0xb5ad9f, pole: 0x77766f, wire: 0x27251f,
};

const SKY_VERT = 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const SKY_FRAG = [
  'uniform vec3 cTop; uniform vec3 cMid; uniform vec3 cLow; uniform vec3 cHor;',
  'varying vec3 vP;',
  'void main(){',
  '  float h = normalize(vP).y;',
  '  vec3 c = mix(cHor, cLow, smoothstep(-0.06, 0.05, h));',
  '  c = mix(c, cMid, smoothstep(0.05, 0.22, h));',
  '  c = mix(c, cTop, smoothstep(0.22, 0.72, h));',
  '  c *= 1.0 + 0.10 * smoothstep(0.0, 0.06, h) * (1.0 - smoothstep(0.06, 0.2, h));',
  '  gl_FragColor = vec4(c, 1.0);',
  '}',
].join(String.fromCharCode(10));

export function createSchoolScene(container, L, sim) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xa8848e, 0.0016);

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(900, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: {
        cTop: { value: new THREE.Color(COL.skyTop) },
        cMid: { value: new THREE.Color(COL.skyMid) },
        cLow: { value: new THREE.Color(COL.skyLow) },
        cHor: { value: new THREE.Color(COL.skyHorizon) },
      },
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
    })
  );
  sky.frustumCulled = false;
  scene.add(sky);

  scene.add(new THREE.HemisphereLight(0xc4b8dc, 0x6a5f4a, 2.1));
  const sun = new THREE.DirectionalLight(0xffa869, 2.4);
  sun.position.set(-180, 22, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -150; sc.right = 150; sc.top = 150; sc.bottom = -150; sc.near = 1; sc.far = 480;
  sun.shadow.bias = -0.0007;
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0x8ea6d6, 0.32);
  fill.position.set(100, 30, -90);
  scene.add(fill);

  // 地形
  const terrainGeo = new THREE.PlaneGeometry(320, 340, 110, 120);
  terrainGeo.rotateX(-Math.PI / 2);
  const tpos = terrainGeo.attributes.position;
  const tcol = new Float32Array(tpos.count * 3);
  const cGrass = new THREE.Color(COL.grass), cDry = new THREE.Color(COL.grassDry);
  for (let i = 0; i < tpos.count; i++) {
    const x = tpos.getX(i), z = tpos.getZ(i);
    tpos.setY(i, heightAt(x, z));
    const t = Math.min(1, Math.abs(x) / 55);
    const c = cDry.clone().lerp(cGrass, t * 0.85 + 0.12);
    const n = 0.9 + Math.random() * 0.2;
    tcol[i * 3] = c.r * n; tcol[i * 3 + 1] = c.g * n; tcol[i * 3 + 2] = c.b * n;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tcol, 3));
  terrainGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(terrainGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  terrain.receiveShadow = true;
  scene.add(terrain);

  function ribbon(halfW, z0, z1, yOff, mat, segs) {
    const g = new THREE.BufferGeometry();
    const v = [], n = [], uv = [];
    for (let i = 0; i <= segs; i++) {
      const z = z0 + (z1 - z0) * (i / segs);
      for (const sx of [-halfW, halfW]) {
        v.push(sx, heightAt(sx, z) + yOff, z);
        n.push(0, 1, 0);
        uv.push((sx / halfW + 1) / 2, (i / segs) * 26);
      }
    }
    const idx = [];
    for (let i = 0; i < segs; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    return m;
  }
  const asphaltMat = new THREE.MeshStandardMaterial({ color: COL.asphalt, roughness: 0.92 });
  const curbMat = new THREE.MeshStandardMaterial({ color: COL.curb, roughness: 0.95 });
  const lineMat = new THREE.MeshStandardMaterial({ color: 0xd9d0af, roughness: 0.8, transparent: true, opacity: 0.7 });
  scene.add(ribbon(6.5, -128, 132, 0.02, curbMat, 220));
  scene.add(ribbon(5.4, -128, 132, 0.07, asphaltMat, 220));
  scene.add(ribbon(0.07, -128, 132, 0.10, lineMat, 220));

  for (const b of L.branches) {
    for (const dir of [-1, 1]) {
      const g = new THREE.PlaneGeometry(b.len, 5.2, 24, 1);
      g.rotateX(-Math.PI / 2);
      const gp = g.attributes.position;
      for (let i = 0; i < gp.count; i++) {
        const lx = gp.getX(i) + dir * (6 + b.len / 2);
        gp.setY(i, heightAt(lx, b.z) + 0.065);
      }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, asphaltMat);
      m.receiveShadow = true;
      scene.add(m);
    }
  }

  // ---------- 建筑 ----------
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const winGeo = new THREE.PlaneGeometry(1, 1);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const winDark = [], winLit = [], clothes = [];

  for (const b of L.buildings) {
    const mesh = new THREE.Mesh(boxGeo, new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.95 }));
    mesh.position.set(b.x, b.y + b.h / 2, b.z);
    mesh.scale.set(b.w, b.h, b.d);
    mesh.castShadow = true; mesh.receiveShadow = true;
    scene.add(mesh);

    const cap = new THREE.Mesh(boxGeo, new THREE.MeshStandardMaterial({ color: 0xb2a793, roughness: 1 }));
    cap.position.set(b.x, b.y + b.h + 0.25, b.z);
    cap.scale.set(b.w + 0.8, 0.5, b.d + 0.8);
    scene.add(cap);

    const floors = Math.floor((b.h - 1.6) / 3.0);
    const colsPer = Math.max(2, Math.floor((b.w - 2.4) / 3.2));
    for (let f = 0; f < floors; f++) {
      const wy = b.y + 2.0 + f * 3.0;
      for (let c = 0; c < colsPer; c++) {
        const wx = b.x - b.w / 2 + 1.9 + c * 3.2;
        const lit = Math.random() < 0.2;
        for (const dz of [b.d / 2 + 0.03, -b.d / 2 - 0.03]) {
          (lit ? winLit : winDark).push({ x: wx, y: wy, z: b.z + dz, ry: 0, w: 1.5, h: 1.7 });
        }
      }
      if (b.kind === 'dorm' && f > 0 && Math.random() < 0.5) {
        clothes.push({ x: b.x + (Math.random() - 0.5) * (b.w - 6), y: wy - 1.0, z: b.z + b.d / 2 + 0.45 });
      }
    }
  }

  function makeWindows(list, color, emissive) {
    if (!list.length) return;
    const mat = new THREE.MeshStandardMaterial({
      color, roughness: 0.6,
      emissive: emissive || 0x000000,
      emissiveIntensity: emissive ? 1.4 : 0,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.InstancedMesh(winGeo, mat, list.length);
    list.forEach((w, i) => {
      dummy.position.set(w.x, w.y, w.z);
      dummy.rotation.set(0, w.ry, 0);
      dummy.scale.set(w.w, w.h, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
  }
  makeWindows(winDark, COL.windowDark, null);
  makeWindows(winLit, COL.windowLit, 0xff9a45);

  if (clothes.length) {
    const cm = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.68, 0.88),
      new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 }),
      clothes.length
    );
    const palette = [0xd06666, 0x5f92d0, 0xe3cd6d, 0xf2f2f2, 0x8cc78c, 0xd187b8];
    clothes.forEach((c, i) => {
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cm.setMatrixAt(i, dummy.matrix);
      cm.setColorAt(i, col.setHex(palette[i % palette.length]));
    });
    cm.instanceMatrix.needsUpdate = true;
    if (cm.instanceColor) cm.instanceColor.needsUpdate = true;
    scene.add(cm);
  }

  // ---------- 小卖部 ----------
  const shop = L.buildings.find((b) => b.kind === 'shop');
  if (shop) {
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x8b9096, roughness: 0.55, metalness: 0.45 });
    const door = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.9), doorMat);
    door.position.set(shop.x - 2, shop.y + 1.45, shop.z + shop.d / 2 + 0.05);
    scene.add(door);
    for (let i = 0; i < 15; i++) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(4.36, 0.04),
        new THREE.MeshStandardMaterial({ color: 0x6c7176, roughness: 0.7 }));
      s.position.set(shop.x - 2, shop.y + 0.12 + i * 0.19, shop.z + shop.d / 2 + 0.06);
      scene.add(s);
    }
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 128;
    const g2 = cv.getContext('2d');
    g2.fillStyle = '#ab2f2b'; g2.fillRect(0, 0, 512, 128);
    g2.strokeStyle = '#efd7a6'; g2.lineWidth = 6; g2.strokeRect(8, 8, 496, 112);
    g2.fillStyle = '#ffeaba';
    g2.font = 'bold 72px "PingFang SC","Microsoft YaHei",sans-serif';
    g2.textAlign = 'center'; g2.textBaseline = 'middle';
    g2.fillText('校园小卖部', 256, 68);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 1.65),
      new THREE.MeshStandardMaterial({ map: tex, emissive: 0xff9a50, emissiveIntensity: 0.4 }));
    sign.position.set(shop.x - 2, shop.y + 3.5, shop.z + shop.d / 2 + 0.07);
    scene.add(sign);

    // Sculta 冰柜：在店门口两侧摆两台
    try {
      const bin = atob(PROPS_GLB_B64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const loader = new GLTFLoader();
      loader.parse(bytes.buffer, '', (gltf) => {
        const proto = gltf.scene;
        proto.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        const spots2 = [
          { x: shop.x - shop.w / 2 - 0.6, z: shop.z + shop.d / 2 + 0.9, ry: 0.1 },
          { x: shop.x - shop.w / 2 - 0.6, z: shop.z + shop.d / 2 + 3.0, ry: 0.1 },
        ];
        for (const sp2 of spots2) {
          const m = proto.clone(true);
          m.position.set(sp2.x, heightAt(sp2.x, sp2.z), sp2.z);
          m.rotation.y = sp2.ry;
          scene.add(m);
        }
      });
    } catch (e) { /* 冰柜加载失败不影响游戏 */ }
  }

  // ---------- 梧桐树 ----------
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 3.4, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: COL.trunk, roughness: 1 });
  const leafGeo = new THREE.IcosahedronGeometry(1, 1);
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, L.trees.length);
  const leaves = new THREE.InstancedMesh(leafGeo,
    new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), L.trees.length * 3);
  trunks.castShadow = leaves.castShadow = true;
  const leafCols = [COL.treeDark, COL.treeMid, COL.treeLight];
  let li = 0;
  L.trees.forEach((t, i) => {
    dummy.position.set(t.x, t.y + 1.7 * t.s, t.z);
    dummy.scale.set(t.s, t.s, t.s);
    dummy.rotation.set(0, i, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    for (let k = 0; k < 3; k++) {
      const ang = k * 2.1 + i;
      const r = k === 0 ? 0 : 1.15 * t.s;
      dummy.position.set(t.x + Math.cos(ang) * r, t.y + (3.9 + (k === 0 ? 0.5 : 0)) * t.s, t.z + Math.sin(ang) * r);
      const s = (k === 0 ? 1.6 : 1.15) * t.s;
      dummy.scale.set(s, s * 0.76, s);
      dummy.rotation.set(k * 0.4, ang, 0);
      dummy.updateMatrix();
      leaves.setMatrixAt(li, dummy.matrix);
      leaves.setColorAt(li, col.setHex(leafCols[(i + k) % 3]));
      li++;
    }
  });
  trunks.instanceMatrix.needsUpdate = true;
  leaves.instanceMatrix.needsUpdate = true;
  if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  scene.add(trunks, leaves);

  // ---------- 电线杆与电线 ----------
  const poleMat = new THREE.MeshStandardMaterial({ color: COL.pole, roughness: 0.95 });
  const poleGeo = new THREE.CylinderGeometry(0.13, 0.19, 9, 6);
  const armGeo = new THREE.BoxGeometry(2.6, 0.11, 0.11);
  L.poles.forEach((p) => {
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(p.x, p.y + 4.5, p.z);
    pole.castShadow = true;
    scene.add(pole);
    for (const h of [8.3, 7.5]) {
      const arm = new THREE.Mesh(armGeo, poleMat);
      arm.position.set(p.x, p.y + h, p.z);
      scene.add(arm);
    }
  });
  const wireMat = new THREE.LineBasicMaterial({ color: COL.wire, transparent: true, opacity: 0.75 });
  for (let i = 0; i < L.poles.length - 1; i++) {
    const a = L.poles[i], b = L.poles[i + 1];
    for (const spec of [[-1.05, 8.3], [1.05, 8.3], [0, 7.5], [-0.85, 7.5], [0.85, 7.5]]) {
      const pts = [];
      for (let t = 0; t <= 12; t++) {
        const u = t / 12;
        pts.push(new THREE.Vector3(
          a.x + spec[0] + (b.x - a.x) * u,
          a.y + spec[1] + (b.y - a.y) * u - Math.sin(u * Math.PI) * 1.15,
          a.z + (b.z - a.z) * u
        ));
      }
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
    }
  }

  // ---------- 围墙 ----------
  const wallGeo = new THREE.BoxGeometry(0.5, 2.6, 10.3);
  const wallMesh = new THREE.InstancedMesh(wallGeo,
    new THREE.MeshStandardMaterial({ color: COL.wallGrey, roughness: 1 }), L.walls.length);
  L.walls.forEach((w, i) => {
    dummy.position.set(w.x, w.y + 1.3, w.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    wallMesh.setMatrixAt(i, dummy.matrix);
  });
  wallMesh.instanceMatrix.needsUpdate = true;
  wallMesh.castShadow = true;
  scene.add(wallMesh);

  // ---------- 操场 ----------
  if (L.field) {
    const f = L.field;
    const track = new THREE.Mesh(new THREE.PlaneGeometry(f.w, f.d),
      new THREE.MeshStandardMaterial({ color: 0x9e5a44, roughness: 1 }));
    track.rotation.x = -Math.PI / 2;
    track.position.set(f.x, f.y + 0.04, f.z);
    track.receiveShadow = true;
    scene.add(track);
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(f.w - 14, f.d - 12),
      new THREE.MeshStandardMaterial({ color: 0x4d6737, roughness: 1 }));
    inner.rotation.x = -Math.PI / 2;
    inner.position.set(f.x, f.y + 0.05, f.z);
    scene.add(inner);
  }

  // ---------- 外卖车 + 骑手 ----------
  const bike = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2e6a8a, roughness: 0.5 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.8 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xa6aeb6, roughness: 0.35, metalness: 0.7 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.11, 0.26), bodyMat);
  deck.castShadow = true; bike.add(deck);
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.26), bodyMat);
  cowl.position.set(0.56, 0.2, 0); cowl.rotation.z = 0.16; bike.add(cowl);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 0.26), darkMat);
  seat.position.set(-0.14, 0.12, 0); bike.add(seat);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.85, 8), metalMat);
  stem.position.set(0.62, 0.5, 0); stem.rotation.z = -0.22; bike.add(stem);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.66, 8), darkMat);
  bar.position.set(0.72, 0.9, 0); bar.rotation.x = Math.PI / 2; bike.add(bar);
  const rack = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.62), darkMat);
  rack.position.set(-0.72, 0.3, 0); bike.add(rack);
  for (let i = 0; i < 2; i++) {
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 16), darkMat);
    wh.rotation.x = Math.PI / 2;
    wh.position.set(i ? -0.62 : 0.62, 0, 0);
    wh.castShadow = true;
    bike.add(wh);
  }
  // 水豚骑手：Sculta 生成的 GLB（base64 内联，file:// 下不能 fetch）
  const rider = new THREE.Group();
  rider.position.set(0.02, 0.08, 0);
  bike.add(rider);
  // 先用占位体，GLB 解析完成后替换（解析是异步的，但很快）
  const riderPlaceholder = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial({ visible: false }));
  rider.add(riderPlaceholder);
  (function loadRider() {
    try {
      const bin = atob(CAPY_GLB_B64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const loader = new GLTFLoader();
      loader.parse(bytes.buffer, '', (gltf) => {
        const model = gltf.scene;
        model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        model.scale.setScalar(1.0);
        rider.remove(riderPlaceholder);
        rider.add(model);
      }, (err) => console.warn('骑手模型解析失败，用占位体', err));
    } catch (e) { console.warn('骑手模型加载异常', e); }
  })();
  // 货塔：InstancedMesh + 倾斜组（跟随物理解算的倾斜角）
  const CRATE_N = 12;
  const crateGeo = new THREE.BoxGeometry(0.24, 0.22, 0.24);
  const crateMat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  const crateMesh = new THREE.InstancedMesh(crateGeo, crateMat, CRATE_N);
  crateMesh.castShadow = true;
  crateMesh.count = 0;
  // InstancedMesh 的包围球按创建时 count 算，count 会变 → 必须关视锥剔除
  crateMesh.frustumCulled = false;
  const crateTilt = new THREE.Group();
  crateTilt.position.set(-0.72, 0.32, 0);
  bike.add(crateTilt);
  crateTilt.add(crateMesh);
  const crateCol = new THREE.Color();
  // 货箱颜色按商品属性：普通=木色，易碎=红，液体=蓝，重物=绿，冰品=浅青
  const ATTR_COLORS = { normal: 0xe8a960, fragile: 0xe8605a, liquid: 0x5fa8e8, heavy: 0x6fbf6a, melt: 0xa8e0f0 };
  const CRATE_COLORS = [0xe8a960, 0xd8c26a, 0xa2d08c, 0xf2a0a8];  // 保留给掉落箱旧逻辑

  function setCrates(n, tx, tz, layers) {
    crateMesh.count = n;
    crateTilt.rotation.set(tz || 0, 0, -(tx || 0));
    for (let i = 0; i < n; i++) {
      _crateM.makeTranslation(0, 0.11 + i * 0.22, 0);
      crateMesh.setMatrixAt(i, _crateM);
      const attr = layers && layers[i];
      const col = attr ? (ATTR_COLORS[attr] || CRATE_COLORS[i % CRATE_COLORS.length]) : CRATE_COLORS[i % CRATE_COLORS.length];
      crateMesh.setColorAt(i, crateCol.setHex(col));
    }
    crateMesh.instanceMatrix.needsUpdate = true;
    if (crateMesh.instanceColor) crateMesh.instanceColor.needsUpdate = true;
  }
  const _crateM = new THREE.Matrix4();
  const _crateT = new THREE.Matrix4();
  setCrates(sim ? sim.info().count : 3, 0, 0);
  bike.position.set(L.spawn.x, heightAt(L.spawn.x, L.spawn.z) + 0.02, L.spawn.z);
  // 车头朝 -Z（上坡方向）。约定：本地 +X 为车头，yaw 旋转后世界方向 = (cos, 0, -sin)
  const yaw = Math.PI / 2;
  bike.rotation.y = yaw;
  scene.add(bike);

  // 地面接触阴影（廉价替代：车下一块软阴影贴图）
  const blobCv = document.createElement('canvas');
  blobCv.width = blobCv.height = 128;
  const bg = blobCv.getContext('2d');
  const grad = bg.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  bg.fillStyle = grad;
  bg.fillRect(0, 0, 128, 128);
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 1.4),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blobCv), transparent: true, depthWrite: false })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.set(bike.position.x, bike.position.y + 0.01, bike.position.z);
  scene.add(blob);


  // ---------- 生活细节：路灯 / 自行车 / 篮球架 ----------
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x6f6d68, roughness: 0.9 });
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xffe3a8, emissive: 0xffb257, emissiveIntensity: 3.2 });
  for (let z = -100; z <= 120; z += 40) {
    for (const side of [-1, 1]) {
      const x = side * 7.6;
      const y = heightAt(x, z);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 5.2, 6), lampMat);
      post.position.set(x, y + 2.6, z);
      post.castShadow = true;
      scene.add(post);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.07, 0.07), lampMat);
      arm.position.set(x - side * 0.42, y + 5.15, z);
      scene.add(arm);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), bulbMat);
      bulb.position.set(x - side * 0.82, y + 5.05, z);
      scene.add(bulb);
      const glow = new THREE.PointLight(0xffb257, 6, 16, 2);
      glow.position.set(x - side * 0.82, y + 4.9, z);
      scene.add(glow);
    }
  }

  // 停车棚里的自行车（简化：两个圈 + 一根斜梁）
  const bikeFrame = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.6, metalness: 0.3 });
  const wheelG = new THREE.TorusGeometry(0.33, 0.035, 6, 14);
  for (let i = 0; i < 14; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const bx = side * 11.5 + (Math.random() - 0.5) * 1.6;
    const bz = -6 - Math.floor(i / 2) * 1.5;
    const by = heightAt(bx, bz);
    const g = new THREE.Group();
    for (const dz of [-0.5, 0.5]) {
      const w = new THREE.Mesh(wheelG, bikeFrame);
      w.position.set(0, 0.33, dz);
      w.rotation.y = Math.PI / 2;
      g.add(w);
    }
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.0), bikeFrame);
    bar2.position.set(0, 0.55, 0);
    g.add(bar2);
    g.position.set(bx, by, bz);
    g.rotation.y = 0.15;
    scene.add(g);
  }

  // 篮球架
  {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 3.4, 8), lampMat);
    pole.position.set(-34, heightAt(-34, 74) + 1.7, 74);
    pole.castShadow = true;
    scene.add(pole);
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.05, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.8 }));
    board.position.set(-34, heightAt(-34, 74) + 3.5, 74);
    scene.add(board);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.03, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0xd9652f, roughness: 0.6 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.set(-34, heightAt(-34, 74) + 2.95, 74.35);
    scene.add(rim);
  }

  // ---------- 相机 + 动态更新 ----------
  const camera = new THREE.PerspectiveCamera(56, innerWidth / innerHeight, 0.1, 1400);
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let camYaw = L.spawn.yaw || 0;

  const _m4 = new THREE.Matrix4();
  const _v3 = new THREE.Vector3();
  const _bikePos = new THREE.Vector3();

  function angleDelta(from, to) {
    let d = to - from;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  // 掉落货箱
  const fallen = [];
  const FALLEN_GEO = new THREE.BoxGeometry(0.24, 0.22, 0.24);
  function spawnFallen(worldPos, vel, colorIdx) {
    const m = new THREE.Mesh(FALLEN_GEO, new THREE.MeshStandardMaterial({
      color: CRATE_COLORS[colorIdx % CRATE_COLORS.length], roughness: 0.85, transparent: true,
    }));
    m.position.copy(worldPos);
    m.castShadow = true;
    scene.add(m);
    fallen.push({ mesh: m, vel, life: 3.2, spin: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9) });
  }

  // 目的地标记
  const marker = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.5, 3.4, 40),
    new THREE.MeshBasicMaterial({ color: 0x57e08e, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(2.9, 2.9, 26, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x57e08e, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false })
  );
  beam.position.y = 13;
  marker.add(ring, beam);
  scene.add(marker);
  marker.visible = false;

  // 目的地标签（画布贴图 sprite）
  function labelSprite(text) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 160;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(20,22,28,0.85)';
    g.beginPath();
    if (g.roundRect) g.roundRect(0, 20, 512, 120, 28); else g.rect(0, 20, 512, 120);
    g.fill();
    g.fillStyle = '#ffd98a';
    g.font = 'bold 56px "PingFang SC","Microsoft YaHei",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 256, 82);
    const t = new THREE.CanvasTexture(c);
    return new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  }
  const label = labelSprite('目的地');
  label.scale.set(5.2, 1.6, 1);
  label.position.y = 4.2;
  marker.add(label);

  // 初始相机位置（避免第一帧跳变）
  {
    const sp = L.spawn;
    const y0 = heightAt(sp.x, sp.z);
    const fx0 = Math.cos(camYaw), fz0 = -Math.sin(camYaw);
    camera.position.set(sp.x - fx0 * 4.6 + (-fz0) * 0.95, y0 + 2.3, sp.z - fz0 * 4.6 + fx0 * 0.95);
    camera.lookAt(sp.x + fx0 * 3, y0 + 2.05, sp.z + fz0 * 3);
  }

  function update(dt, info) {
    const p = info.pos, q = info.rot;

    bike.position.set(p.x, p.y, p.z);
    bike.quaternion.set(q.x, q.y, q.z, q.w);

    // 货塔倾斜
    setCrates(info.count, info.tiltX || 0, info.tiltZ || 0, info.layers);

    // 落地阴影跟随
    blob.position.set(p.x, p.y + 0.01, p.z);

    // 掉落货箱：顺着坡往下滚
    for (let i = fallen.length - 1; i >= 0; i--) {
      const f = fallen[i];
      f.vel.y -= 22 * dt;
      f.mesh.position.addScaledVector(f.vel, dt);
      const gy = heightAt(f.mesh.position.x, f.mesh.position.z) + 0.12;
      if (f.mesh.position.y < gy) {
        f.mesh.position.y = gy;
        f.vel.multiplyScalar(0.35);
        f.vel.y = Math.abs(f.vel.y) * 0.3;
      }
      f.mesh.rotation.x += f.spin.x * dt;
      f.mesh.rotation.y += f.spin.y * dt;
      f.mesh.rotation.z += f.spin.z * dt;
      f.life -= dt;
      if (f.life < 0.5) f.mesh.material.opacity = Math.max(0, f.life / 0.5);
      if (f.life <= 0) { scene.remove(f.mesh); f.mesh.material.dispose(); fallen.splice(i, 1); }
    }

    // 目的地标记（贴地高度用地形）
    if (info.order) {
      const d = info.order.dest;
      const gy = heightAt(d.x, d.z);
      marker.position.set(d.x, gy, d.z);
      marker.visible = true;
      ring.position.y = 0.06;
      ring.scale.setScalar(1 + Math.sin(performance.now() / 320) * 0.05);
    } else {
      marker.visible = false;
    }

    // 镜头：过肩跟随
    const speedN = Math.min(Math.abs(info.speed) / 14, 1);
    const yaw = Math.atan2(q.y, q.w) * 2;
    camYaw += angleDelta(camYaw, yaw) * Math.min(1, dt * 5.5);
    const cy = Math.cos(camYaw), sy = Math.sin(camYaw);
    const back = 4.4 + speedN * 0.8;
    const camH = 2.25 + speedN * 0.2;
    const lateral = 0.95;
    camPos.set(p.x - cy * back - sy * lateral, p.y + camH, p.z + sy * back - cy * lateral);
    camera.position.lerp(camPos, Math.min(1, dt * 8));
    camLook.set(p.x + cy * 3.0 + sy * 0.3, p.y + 1.6, p.z - sy * 3.0 + cy * 0.3);
    camera.lookAt(camLook);
    camera.fov = 56 + speedN * 9;
    camera.updateProjectionMatrix();

    // 太阳阴影跟着车走
    sun.position.set(p.x - 150, 60, p.z + 70);
    sun.target.position.set(p.x, 0, p.z);
    sun.target.updateMatrixWorld();

    sky.position.copy(camera.position);
    renderer.render(scene, camera);
  }

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  return { update, spawnFallen, camera, scene, renderer, bike, sun, setCrates };
}
