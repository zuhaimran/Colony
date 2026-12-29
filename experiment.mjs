/* Writes results.js, the figures shown on the site. Run after training: node experiment.mjs */
import fs from 'node:fs';
const {BANK,experiment}=new Function(['engine.js','models.js'].map(f=>fs.readFileSync(f,'utf8')).join('\n')+';return{BANK,experiment}')();
fs.writeFileSync('results.js','const RESULTS='+JSON.stringify(experiment(200,200000,30,BANK))+';\n');
