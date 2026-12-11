// Prints the raise plan for a payload: node tests/plan_check.mjs [data/barn-24x24.json]
import { readFileSync } from 'node:fs';
import { buildModel } from '../js/model.js';
import { plan } from '../js/planner.js';
const p = JSON.parse(readFileSync(process.argv[2] || 'data/barn-24x24.json', 'utf8'));
const m = buildModel(p), pl = plan(m);
console.log('order', pl.order.map(i => m.bents[i].name).join(' → '));
for (const i of pl.order) {
  const b = pl.bents[i], s = b.strut;
  console.log(`${m.bents[i].name.padEnd(7)} lies ${b.s < 0 ? 'front' : 'back'}  ${b.lift}${b.lifter !== null ? ' off ' + m.bents[b.lifter].name : ''}` +
    `  W ${Math.round(b.mass.W)} lb  tackle ${Math.round(b.tackle)} lb  defer ${b.defer}  late [${b.late}]` +
    (s ? `  strut ${s.ja}" up, sleds ${s.sb}" → ${Math.round(s.stop)}", L ${Math.round(s.L)}", pull ${Math.round(s.peak)} lb, cant ${Math.round(b.cantLen)}"` : '  NO STRUT'));
}
for (const u of pl.units) console.log(`unit ${m.bents[u.i].name}: ${Math.round(u.mass.W)} lb, swing line ${Math.round(u.peak)} lb`);
for (const w of pl.warn) console.log('warn:', w);
