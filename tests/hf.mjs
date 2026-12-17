import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
const nr = 2, nc = 2;
const heights = new Float32Array((nr + 1) * (nc + 1));
for (let i = 0; i <= nr; i++) for (let j = 0; j <= nc; j++) heights[i * (nc + 1) + j] = j * 10; // 只随 j 变
world.createCollider(RAPIER.ColliderDesc.heightfield(nr, nc, heights, { x: 200, y: 1, z: 200 }));
function drop(x, z) {
  const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, 60, z));
  world.createCollider(RAPIER.ColliderDesc.ball(0.3), b);
  return b;
}
const b3 = drop(0, 50), b4 = drop(0, -50);
for (let i = 0; i < 400; i++) world.step();
console.log('z=+50 y=', b3.translation().y.toFixed(1), ' z=-50 y=', b4.translation().y.toFixed(1));

