import { buildSchool } from './layout-school.js';
import { createSchoolScene } from './render-school.js';

const L = buildSchool(11);
const view = createSchoolScene(document.getElementById('app'), L);
view.render();
document.title = 'SCHOOL b=' + L.buildings.length + ' t=' + L.trees.length;
const d = document.createElement('div');
d.id = 'png';
d.textContent = view.renderer.domElement.toDataURL('image/png');
document.body.appendChild(d);
const m = document.createElement('div');
m.id = 'meta';
m.textContent = JSON.stringify({ b: L.buildings.length, t: L.trees.length, poles: L.poles.length, spots: L.spots.length });
document.body.appendChild(m);
