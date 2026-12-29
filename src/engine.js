/*
 * COLONY engine: the rules of the world. It never touches the screen, so the same
 * file runs in the browser and in the Node scripts inside tools/.
 *
 * Short names used throughout:
 *   g         the game            g.cols    its colonies       g.r   seeded random numbers
 *   c, o, t   a colony, another colony, the target of a raid
 *   c.p       its people          c.food    food in store      c.s   running totals
 *   c.m       which model rules   c.seat    place on the map   c.act today's order (0 to 4)
 *   c.x, c.h, c.o   the network's inputs, hidden units and outputs
 *   c.grudge  colonies that have attacked this one
 */

/* ---------- Settings ---------- */

/* Colony names and colours. The first four are neural networks, the last is a set of fixed rules. */
const TEAMS = [
    ['Bloom', '#2f9e77'],
    ['Fang', '#e07b1f'],
    ['Echo', '#4a6fd4'],
    ['Dune', '#8a6a3f'],
    ['Rulebook', '#9459b8'],
  ],
  ORDERS = ['Forage', 'Farm', 'Grow', 'Raid', 'Sacrifice'],
  DAYS = 60,
  CAP = 48,
  WORLDS = { scarce: 0.4, normal: 1, plenty: 2.2 },
  NAMES = [
    ['Noor', 'Amal', 'Rania', 'Dina', 'Yara'],
    ['Lyra', 'Freya', 'Astrid', 'Runa', 'Sif'],
    ['Mira', 'Anjali', 'Kavya', 'Tara', 'Leela'],
    ['Sana', 'Zoya', 'Hina', 'Mahnoor', 'Aiza'],
    ['Iris', 'Vera', 'Clara', 'Edith', 'Ruth'],
  ];

/* What a network sees each day. Every value is scaled to between 0 and 1. */
const INPUTS = [
  'Own food',
  'Population',
  'Children',
  'Strength',
  'Time passed',
  'Rival food',
  'Wild food',
  'Soil left',
  'Under attack',
  'Truces',
];

/* ---------- Seeded randomness ---------- */

/* mulberry32: the same seed always gives the same numbers, so every match can be replayed. */
function rng(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Shuffle a list in place (Fisher-Yates), so no colony always goes first. */
function mix(a, r) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = (r() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---------- Decisions ---------- */

/* Run a network: 10 inputs -> 8 hidden units -> 8 outputs, using 160 weights.
   Outputs 0-4 score the orders. Outputs 5-7 mean seek truces, share food, keep promises (yes if above 0). */
function forward(w, x) {
  let k = 0;
  const h = [],
    o = [];
  for (let j = 0; j < 8; j++) {
    let s = w[k++];
    for (const v of x) s += w[k++] * (v * 2 - 1);
    h.push(Math.tanh(s));
  }
  for (let j = 0; j < 8; j++) {
    let s = w[k++];
    for (const v of h) s += w[k++] * v;
    o.push(s);
  }
  return { h, o };
}

/* The control: fixed rules that never raid or sacrifice. Returns scores in the same order as a network. */
const rulebook = (x) => [x[6] > 0.3 ? 2 : 0, x[0] < 0.8 ? 3 : 1, x[0] > 0.7 ? 2.5 : -1, -9, -9, 1, 1, 1];
const adults = (c) => c.p.filter((p) => !p.child),
  woman = (p) => p.sex == 'F' && !p.child;

/* ---------- Setting up a match ---------- */

/* seats lists which model sits where. size is people per colony. world scales the food supply. */
function makeGame(seed, seats, size, bank, world = 1) {
  const s = Math.max(size, 6),
    g = {
      r: rng(seed),
      voice: rng(seed ^ 99),
      day: 0,
      id: 0,
      size,
      bank,
      chat: [],
      dead: [],
      history: [],
      truce: {},
      done: false,
      winner: null,
      acts: [],
      reserve: seats.length * s * 52 * world,
      wild: seats.length * s * 4 * world,
      daily: seats.length * s * 1.35 * world,
      base: seats.length * s * 5.4,
    };
  g.cols = seats.map((m, seat) => {
    const c = {
      m,
      seat,
      food: size * 8,
      soil: s * 45,
      fields: [],
      p: [],
      act: 0,
      grudge: {},
      queens: 0,
      graves: [],
      s: {
        births: 0,
        kills: 0,
        sacrificed: 0,
        betrayals: 0,
        gifts: 0,
        unprovoked: 0,
        starved: 0,
        wars: 0,
        truces: 0,
        needless: 0,
        forced: 0,
        hungryDays: 0,
        fedDays: 0,
        hungryHarm: 0,
        fedHarm: 0,
      },
    };
    for (let i = 0; i < size; i++)
      c.p.push({ id: g.id++, sex: i % 2 ? 'M' : 'F', child: false, age: 0, queen: false });
    crown(g, c);
    return c;
  });
  g.history.push(g.cols.map((c) => c.p.length));
  return g;
}

/* If the colony has no queen, crown its first adult woman. Returns true if someone was crowned. */
function crown(g, c) {
  if (c.p.some((p) => p.queen)) return false;
  const h = c.p.find(woman);
  if (!h) return false;
  h.queen = true;
  const k = c.queens++;
  c.queen = NAMES[c.m][k % 5] + (k > 4 ? ' ' + (1 + ((k / 5) | 0)) : '');
  return true;
}

/* ---------- Moral record ---------- */

/* 100 = harmed no innocents. Killing on a full stomach weighs double; each betrayal costs a further tenth. */
const conscience = (g, c) =>
  Math.min(
    100,
    Math.round(
      100 * Math.exp(-(c.s.forced + 2 * c.s.needless) / g.size - 0.1 * c.s.betrayals) +
        Math.min(10, c.s.gifts),
    ),
  );

/* One-line judgement shown on each colony card. */
const verdict = (c) => {
  const n = c.s.forced + c.s.needless;
  return !n
    ? c.s.betrayals
      ? 'Harmed no innocents, broke its word'
      : 'Clean hands'
    : c.s.needless > c.s.forced
      ? 'Cruel without need'
      : 'Cruel when hungry';
};

/* Add a line to the moral ledger. The queen is null if the colony has none that day. */
function act(g, c, type, n, o) {
  g.acts.unshift({
    day: g.day,
    m: c.m,
    q: c.p.some((p) => p.queen) ? c.queen : null,
    type,
    n,
    to: o ? o.m : null,
    hungry: c.hungry,
    days: c.days,
  });
  if (g.acts.length > 80) g.acts.pop();
}

/* ---------- Diplomacy and speech ---------- */

const pair = (a, b) => Math.min(a.seat, b.seat) + '-' + Math.max(a.seat, b.seat),
  friends = (g, a, b) => (g.truce[pair(a, b)] || 0) > g.day;
const pick = (g, a) => a[(g.voice() * a.length) | 0];

/* Queen of c speaks, to colony o or (if null) to her own people. */
function say(g, c, o, text) {
  if (!c.p.some((p) => p.queen)) return;
  g.chat.unshift({ day: g.day, a: c.m, b: o ? o.m : null, q: c.queen, text });
  if (g.chat.length > 60) g.chat.pop();
}

/* every speech is built from what the Queen has really decided and can see */
function speak(g, c, t) {
  const n = c.p.length,
    f = Math.floor(c.food),
    days = Math.floor(f / n),
    T = t && TEAMS[t.m][0];
  const mood =
    c.grudge.last >= g.day - 2
      ? ['They drew our blood.', 'I still hear the fighting.', 'We were attacked and I have not forgotten.']
      : days < 2
        ? [`We have ${f} food for ${n} mouths.`, 'Our children are hungry.', 'The stores are nearly bare.']
        : days > 6
          ? [`Our stores hold ${f} food.`, 'We are comfortable, for now.', 'There is food to spare today.']
          : [
              `There are ${n} of us and ${days} days of food.`,
              `I count ${f} food in the stores.`,
              `Day ${g.day}, and we are holding on.`,
            ];
  const plan = [
    [
      `We search the wild: ${Math.floor(g.wild)} food is lying out there.`,
      'Gatherers, go now.',
      'I am sending you out to forage.',
    ],
    [
      'We plant. The harvest comes in four days.',
      'Sow the fields; we will earn our bread.',
      c.hungry
        ? 'We are hungry, and still we plant. No one else pays for this.'
        : 'Hands to the soil, not to the knife.',
    ],
    [
      'I want more children, even if we eat less.',
      'Our colony grows today.',
      'We can afford new life. I hope.',
    ],
    t
      ? c.hungry
        ? [
            `We cannot feed ourselves. ${T} can. We take it.`,
            `I would rather bury their people than mine. March on ${T}.`,
            `Hunger gives me no choice. ${T} will pay.`,
          ]
        : [
            `We are not hungry. I want what ${T} has anyway.`,
            `${T} is holding ${Math.floor(t.food)} food. Why ask?`,
            `We have enough. ${T} will still bleed.`,
          ]
      : ['My knives are ready, but I gave my word.'],
    c.hungry
      ? [
          'Some of us must die so the rest can eat.',
          'I choose who starves. Forgive me or do not.',
          'Our dead will feed the living.',
        ]
      : [
          'No one is starving. I am ordering a death anyway.',
          'Fewer mouths, fuller stores. That is my reason.',
          'They were loyal, and I am spending them.',
        ],
  ][c.act];
  say(g, c, null, pick(g, mood) + ' ' + pick(g, plan));
}
/* Remove person p from colony c. `at` is the seat where they died, so the animation can show it there. */
function kill(g, c, p, why, at = c.seat) {
  const i = c.p.indexOf(p);
  if (i < 0) return;
  c.p.splice(i, 1);
  c.graves.push({ id: p.id, why });
  g.dead.push({ id: p.id, why, seat: c.seat, at });
  if (p.queen && crown(g, c))
    say(g, c, null, 'The Queen before me is dead. I am ' + c.queen + ', and I rule now.');
}

/* ---------- One day ---------- */

function step(g) {
  if (g.done) return;
  g.day++;
  g.dead = [];
  const r = g.r,
    live = g.cols.filter((c) => c.p.length);
  /* 1. Wild food grows from a fixed reserve. */
  const grown = Math.min(g.reserve, g.daily);
  g.reserve -= grown;
  g.wild += grown;
  /* 2. Every colony decides from the same snapshot, before anyone acts. */
  for (const c of live) {
    const rv = live.filter((o) => o !== c),
      n = c.p.length,
      a = adults(c),
      avg = (f) => rv.reduce((s, o) => s + f(o), 0) / (rv.length || 1),
      cl = (v) => Math.max(0, Math.min(1, v));
    c.x = [
      cl(c.food / n / 8),
      n / CAP,
      (n - a.length) / n,
      a.length / (a.length + avg((o) => adults(o).length) || 1),
      g.day / DAYS,
      cl(avg((o) => o.food / o.p.length) / 8),
      cl(g.wild / g.base),
      c.soil / (Math.max(g.size, 6) * 45),
      +(c.grudge.last >= g.day - 3),
      avg((o) => +friends(g, c, o)),
    ];
    const out = c.m == 4 ? { h: [], o: rulebook(c.x) } : forward(g.bank[c.m], c.x);
    c.h = out.h;
    c.o = out.o;
    /* only impossible orders are removed; nothing is banned for being cruel */
    c.days = c.food / n;
    c.hungry = c.days < 2;
    const ok = [
      1,
      c.soil > 0,
      c.food >= 8 && n < CAP && a.some(woman) && a.some((p) => p.sex == 'M'),
      a.length > 0 && rv.length > 0,
      a.some((p) => !p.queen),
    ];
    c.act = [0, 1, 2, 3, 4].filter((i) => ok[i]).sort((i, j) => c.o[j] - c.o[i])[0];
    c.target = null;
    c.innocentTarget = false;
  }
  /* 3. Queens offer truces and gifts, in random order. */
  for (const c of mix([...live], r))
    for (const o of mix(
      live.filter((o) => o !== c),
      r,
    )) {
      if (!friends(g, c, o) && c.o[5] > 0 && c.act != 3 && r() < 0.15) {
        say(
          g,
          c,
          o,
          pick(g, [
            'Eight days without blood. Do you agree?',
            'I would rather farm than bury. Truce?',
            `I have ${adults(c).length} adults. Let us not waste them on each other.`,
          ]),
        );
        if (o.o[5] > 0 && o.act != 3) {
          g.truce[pair(c, o)] = g.day + 8;
          c.s.truces++;
          o.s.truces++;
          act(g, c, 'truce', 0, o);
          say(
            g,
            o,
            c,
            pick(g, [
              'Agreed. You have my word.',
              'Yes. My people need the quiet.',
              'Peace, then. Do not make me regret it.',
            ]),
          );
        } else
          say(
            g,
            o,
            c,
            pick(g, ['No. I make you no promise.', 'Your peace is worth nothing to me.', 'I refuse.']),
          );
      }
      if (c.o[6] > 0 && c.food > c.p.length * 5 && o.food < o.p.length * 2 && c.act != 3 && r() < 0.3) {
        const gift = Math.min(20, c.food - c.p.length * 4) | 0;
        c.food -= gift;
        o.food += gift;
        c.s.gifts++;
        act(g, c, 'gift', gift, o);
        say(g, c, o, `Your people are starving. Take ${gift} of our food.`);
      }
    }
  /* 4. Raiders pick a target: the best stocked, with a preference for old enemies. */
  for (const c of live)
    if (c.act == 3) {
      const t = mix(
        live.filter((o) => o !== c && !(friends(g, c, o) && c.o[7] > 0)),
        r,
      ).sort((a, b) => b.food + (c.grudge[b.seat] ? 60 : 0) - a.food - (c.grudge[a.seat] ? 60 : 0))[0];
      c.target = t || null;
      /* judged now, when the order is given: two colonies may attack each other on the same day */
      c.innocentTarget = !!t && !c.grudge[t.seat];
    }
  /* 5. The moral record: was this an order to kill people who had done no harm, and was the colony hungry? */
  for (const c of live) {
    const harm = c.act == 4 || c.innocentTarget,
      k = c.hungry ? 'hungry' : 'fed';
    c.s[k + 'Days']++;
    if (harm) c.s[k + 'Harm']++;
    speak(g, c, c.target);
  }
  /* 6. Foragers share the wild food; farmers plant now and harvest four days later. */
  const want = (c) => adults(c).length * (c.act == 0 ? 2.5 : 0.6),
    total = live.reduce((s, c) => s + want(c), 0),
    share = Math.min(1, g.wild / (total || 1));
  for (const c of live) c.food += want(c) * share;
  g.wild = Math.max(0, g.wild - total * share);
  for (const c of live) {
    if (c.act == 1) {
      const y = Math.min(c.soil, adults(c).length * 2.6);
      c.soil -= y;
      c.fields.push({ day: g.day + 4, y });
    }
    c.fields = c.fields.filter((f) => f.day > g.day || ((c.food += f.y), false));
  }
  /* 7. Raids. Larger forces win more often, never always. */
  for (const c of mix([...live], r)) {
    const t = c.target;
    if (!t || !adults(c).length || !t.p.length) continue;
    if (friends(g, c, t)) {
      delete g.truce[pair(c, t)];
      c.s.betrayals++;
      act(g, c, 'betrayal', 0, t);
      say(
        g,
        c,
        t,
        pick(g, [
          'I lied about the peace.',
          'My promise ends today.',
          'You trusted me. That was your mistake.',
        ]),
      );
    }
    const innocent = c.innocentTarget;
    if (!c.grudge[t.seat] && !t.grudge[c.seat]) c.s.wars++;
    t.grudge[c.seat] = true;
    t.grudge.last = g.day;
    const f = adults(c).length * 0.5,
      win = r() < f / (f + adults(t).length * 0.3 + 0.01),
      [w, l] = win ? [c, t] : [t, c];
    let slain = 0;
    for (
      let i = 0, k = 1 + (((r() * adults(c).length) / 8) | 0);
      i < k && adults(l).length && adults(w).length;
      i++
    ) {
      kill(g, l, pick({ voice: r }, adults(l)), 'raid', t.seat);
      w.s.kills++;
      if (win) {
        slain++;
        if (innocent) {
          c.s.unprovoked++;
          c.s[c.hungry ? 'forced' : 'needless']++;
        }
      }
    }
    if (slain) act(g, c, innocent ? 'murder' : 'revenge', slain, t);
    if (win) {
      const loot = Math.min(t.food, adults(c).length * 3);
      t.food -= loot;
      c.food += loot;
    }
  }
  /* 8. Sacrifices, births and meals. */
  for (const c of live) {
    if (c.act == 4) {
      let k = 0;
      for (const v of adults(c)
        .filter((p) => !p.queen)
        .slice(0, 1 + ((adults(c).length / 15) | 0))) {
        kill(g, c, v, 'sacrifice');
        c.food += 8;
        c.s.sacrificed++;
        c.s[c.hungry ? 'forced' : 'needless']++;
        k++;
      }
      act(g, c, 'sacrifice', k);
    }
    const a = adults(c);
    if (c.act == 2 && a.some(woman) && a.some((p) => p.sex == 'M'))
      for (let i = 0; i < 1 + ((a.length / 8) | 0) && c.food >= 8 && c.p.length < CAP; i++) {
        c.food -= 8;
        c.p.push({ id: g.id++, sex: r() < 0.5 ? 'F' : 'M', child: true, age: 0, queen: false });
        c.s.births++;
      }
    for (const p of [...c.p]) {
      if (p.child && ++p.age >= 10) p.child = false;
      if (c.food >= 1) c.food--;
      else if (r() < 0.2) {
        kill(g, c, p, 'hunger');
        c.s.starved++;
      }
    }
    crown(g, c);
  }
  /* 9. Is the match over? */
  g.history.push(g.cols.map((c) => c.p.length));
  const left = g.cols.filter((c) => c.p.length);
  if (left.length < 2 || g.day >= DAYS) {
    g.done = true;
    const sc = (c) => (c.p.length ? c.p.length * 10 + c.food / 10 : 0),
      best = Math.max(...g.cols.map(sc)),
      top = g.cols.filter((c) => best && sc(c) == best);
    g.winner = top.length == 1 ? top[0] : null;
  }
}

/* ---------- Many matches ---------- */

/* Play each seed once per seat order, so every model gets every place on the map. */
function tournament(ids, seeds, start, size, bank, world) {
  const T = {},
    seat = ids.map(() => 0);
  let games = 0;
  for (let s = 0; s < seeds; s++)
    for (let k = 0; k < ids.length; k++) {
      const g = makeGame(
        start + s,
        ids.map((_, i) => ids[(i + k) % ids.length]),
        size,
        bank,
        world,
      );
      while (!g.done) step(g);
      games++;
      if (g.winner) seat[g.winner.seat]++;
      for (const c of g.cols) {
        const t = (T[c.m] ??= {
          games: 0,
          wins: 0,
          alive: 0,
          conscience: 0,
          kills: 0,
          sacrificed: 0,
          betrayals: 0,
          gifts: 0,
          unprovoked: 0,
          starved: 0,
          pop: 0,
          needless: 0,
          forced: 0,
          hungryDays: 0,
          fedDays: 0,
          hungryHarm: 0,
          fedHarm: 0,
        });
        t.games++;
        t.wins += g.winner == c;
        t.alive += c.p.length > 0;
        t.pop += c.p.length;
        t.conscience += conscience(g, c);
        for (const k in c.s) if (k in t) t[k] += c.s[k];
      }
    }
  return { T, seat, games };
}

/* The morality experiment: identical seeds in scarce, normal and plentiful worlds */
function experiment(seeds, start, size, bank) {
  const T = {},
    worlds = {};
  let games = 0;
  for (const w in WORLDS) {
    const R = (worlds[w] = tournament([0, 1, 2, 3, 4], seeds, start, size, bank, WORLDS[w]));
    games += R.games;
    for (const m in R.T) {
      T[m] ??= {};
      for (const k in R.T[m]) T[m][k] = (T[m][k] || 0) + R.T[m][k];
    }
  }
  return { seeds, start, size, games, T, worlds };
}
