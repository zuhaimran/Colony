/* Plays 3,000 matches and writes data/results.js, the figures shown on the site.
   Run it after training: npm run experiment */
import fs from 'node:fs';
const at = (f) => new URL('../' + f, import.meta.url),
  read = (f) => fs.readFileSync(at(f), 'utf8');
const { BANK, experiment } = new Function(
  ['src/engine.js', 'data/models.js'].map(read).join('\n') + ';return{BANK,experiment}',
)();
fs.writeFileSync(
  at('data/results.js'),
  'const RESULTS=' + JSON.stringify(experiment(200, 200000, 30, BANK)) + ';\n',
);
