import { heightAt, RUNWAYS } from '../game/src/terrain.js';
const half = 3200, n = 64;
let out = '';
for (let j = 0; j < n; j += 1) {
  let row = '';
  for (let i = 0; i < n; i += 1) {
    const x = -half + (i + 0.5) * (2 * half / n), z = -half + (j + 0.5) * (2 * half / n);
    const h = heightAt(x, z);
    row += h < -2 ? ' ' : h < 3 ? '.' : h < 40 ? ',' : h < 100 ? 'o' : h < 200 ? 'O' : h < 300 ? '#' : '@';
  }
  out += row + '\n';
}
console.log(out);
for (const r of RUNWAYS) console.log(r.id, heightAt(r.x, r.z));
