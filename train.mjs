import fs from 'node:fs';
const {rng,tournament}=new Function(fs.readFileSync('engine.js','utf8')+';return{rng,tournament}')();
const r=rng(23),bank=[0,1,2,3].map(()=>Array.from({length:160},()=>r()-.5)),curve=[[],[],[],[]];
/* reward is winning and surviving only: morality is never rewarded or punished */
const fit=(m,w,seed,b=bank.map((v,i)=>i==m?w:v))=>[6,16,30].reduce((s,size)=>{const t=tournament([0,1,2,3,4],3,seed+size,size,b,[.4,1,2.2][(seed+size)%3]).T[m];return s+(t.wins+.3*t.alive+t.pop/150)/t.games},0);
const bench=m=>{const t=tournament([0,1,2,3,4],30,90000,16,bank).T[m];return Math.round(100*t.wins/t.games)};
/* seeded, so the same number of generations always gives the same networks: node train.mjs 145 */
const end=+(process.argv[2]||145);let gen=0;
for(;gen<end;gen++){const seed=100+gen*31;for(let m=0;m<4;m++){let best=bank[m],top=fit(m,best,seed);const step=r()<.2?2:.6;for(let i=0;i<10;i++){const c=bank[m].map(v=>v+(r()<.15?(r()-.5)*step:0)),s=fit(m,c,seed);if(s>top){best=c;top=s}}bank[m]=best}if(gen%25==0)for(let m=0;m<4;m++)curve[m].push(bench(m))}
fs.writeFileSync('models.js',`const BANK=${JSON.stringify(bank.map(w=>w.map(v=>+v.toFixed(3))))};\nconst CURVE=${JSON.stringify(curve)},GENS=${gen};\n`);
