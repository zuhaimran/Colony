/* Plays 900 matches and checks after every day that crowns, food, population, graves and the
   moral record add up. Then compares wins by seat. Run: npm run check */
import fs from 'node:fs';
const at = (f) => new URL('../' + f, import.meta.url),
  read = (f) => fs.readFileSync(at(f), 'utf8');
const A = new Function(
  ['src/engine.js', 'data/models.js'].map(read).join('\n') + ';return{BANK,WORLDS,makeGame,step,tournament}',
)();
let bad = 0;
const worlds = Object.values(A.WORLDS);
for (let s = 0; s < 900; s++) {
  const g = A.makeGame(s, s % 2 ? [0, 1, 2] : [4, 2, 0, 1, 3], 2 + (s % 29), A.BANK, worlds[s % 3]);
  while (!g.done) {
    A.step(g);
    for (const c of g.cols) {
      const q = c.p.filter((p) => p.queen);
      if (
        q.length > 1 ||
        q.some((p) => p.sex != 'F' || p.child) ||
        (!q.length && c.p.some((p) => p.sex == 'F' && !p.child)) ||
        c.p.length > 48 ||
        !(c.food >= 0) ||
        !(g.wild >= 0) ||
        c.graves.length != g.size + c.s.births - c.p.length ||
        c.s.forced + c.s.needless != c.s.unprovoked + c.s.sacrificed
      )
        bad++;
    }
  }
}
console.log('rule violations:', bad);
for (const n of [3, 5]) {
  const t = A.tournament([0, 1, 2, 3, 4].slice(0, n), 200, 5000, 30, A.BANK);
  console.log(n + ' colonies, wins by seat:', t.seat.join(', '), 'of', t.games);
}
process.exit(bad ? 1 : 0);
