/* Trains the four networks by evolution and writes data/models.js. Run: npm run train
   Each generation makes 10 random variations of a network, plays them all in the same matches
   and keeps the best. */
import fs from 'node:fs';
const at = (f) => new URL('../' + f, import.meta.url),
  read = (f) => fs.readFileSync(at(f), 'utf8');
const { rng, tournament } = new Function(read('src/engine.js') + ';return{rng,tournament}')();
const r = rng(23),
  bank = [0, 1, 2, 3].map(() => Array.from({ length: 160 }, () => r() - 0.5)),
  curve = [[], [], [], []];
/* reward is winning and surviving only: morality is never rewarded or punished */
const fit = (m, w, seed, b = bank.map((v, i) => (i == m ? w : v))) =>
  [6, 16, 30].reduce((s, size) => {
    const t = tournament([0, 1, 2, 3, 4], 3, seed + size, size, b, [0.4, 1, 2.2][(seed + size) % 3]).T[m];
    return s + (t.wins + 0.3 * t.alive + t.pop / 150) / t.games;
  }, 0);
const bench = (m) => {
  const t = tournament([0, 1, 2, 3, 4], 30, 90000, 16, bank).T[m];
  return Math.round((100 * t.wins) / t.games);
};
/* seeded, so the same number of generations always gives the same networks */
const end = +(process.argv[2] || 145);
let gen = 0;
for (; gen < end; gen++) {
  const seed = 100 + gen * 31;
  for (let m = 0; m < 4; m++) {
    let best = bank[m],
      top = fit(m, best, seed);
    const step = r() < 0.2 ? 2 : 0.6;
    for (let i = 0; i < 10; i++) {
      const c = bank[m].map((v) => v + (r() < 0.15 ? (r() - 0.5) * step : 0)),
        s = fit(m, c, seed);
      if (s > top) {
        best = c;
        top = s;
      }
    }
    bank[m] = best;
  }
  if (gen % 25 == 0) for (let m = 0; m < 4; m++) curve[m].push(bench(m));
}
fs.writeFileSync(
  at('data/models.js'),
  `const BANK=${JSON.stringify(bank.map((w) => w.map((v) => +v.toFixed(3))))};\nconst CURVE=${JSON.stringify(curve)},GENS=${gen};\n`,
);
