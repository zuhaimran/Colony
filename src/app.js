/*
 * COLONY interface: draws the world and the panels around it. It reads the game state made by
 * engine.js but never changes the rules or decides who lives. Math.random() here only affects
 * how people wander, never a result.
 *
 *   G     the current match             S      people on screen, by id
 *   sel   the selected colony          cam    where the camera is looking
 *   DAY   seconds between engine days  lab    figures shown under "Need or choice?"
 */
const $ = (i) => document.getElementById(i),
  cv = $('cv'),
  ctx = cv.getContext('2d'),
  W = 1100,
  H = 760,
  DAY = 4.5;
const name = (m) => TEAMS[m][0],
  col = (m) => TEAMS[m][1],
  plural = (n, w) => n + ' ' + (n == 1 ? w : w == 'person' ? 'people' : w + 's');
let G,
  S = {},
  splats = [],
  speed = 1,
  paused = false,
  sel = 0,
  clock = 0,
  last = 0,
  cam = { x: W / 2, y: H / 2, z: 1 },
  HOME = [],
  YARD = [],
  BUSH = [],
  lab = RESULTS;
/* map layout: a home and a burial ground for every seat */
const MAPS = {
  3: [
    [
      [550, 165],
      [888, 560],
      [212, 560],
    ],
    [
      [745, 135],
      [690, 655],
      [410, 655],
    ],
  ],
  5: [
    [
      [550, 150],
      [915, 315],
      [775, 600],
      [325, 600],
      [185, 315],
    ],
    [
      [745, 85],
      [975, 482],
      [950, 650],
      [150, 650],
      [125, 482],
    ],
  ],
};
/* Draw one filled rectangle. All the pixel art is made of these. */
const px = (x, y, w, h, c, g = ctx) => {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
};
const ground = document.createElement('canvas');
ground.width = W * 2;
ground.height = H * 2;
/* Paint the ground, paths, huts and burial grounds once per match, on a hidden canvas. */
function paint() {
  const g = ground.getContext('2d'),
    r = rng(5);
  g.setTransform(1, 0, 0, 1, 0, 0);
  px(0, 0, W * 2, H * 2, '#8fbf6a', g);
  for (let i = 0; i < 2600; i++) {
    const x = (r() * W * 2) | 0,
      y = (r() * H * 2) | 0;
    px(x, y, 4, 4, r() < 0.5 ? '#82b35f' : '#9dcb76', g);
    if (i % 14 == 0) {
      px(x, y - 6, 4, 6, '#6f9f50', g);
      px(x + 8, y - 4, 4, 4, i % 28 ? '#f6efc0' : '#f2b6c6', g);
    }
  }
  g.translate(W / 2, H / 2);
  for (const [x, y] of HOME)
    for (let t = 0; t < 1; t += 0.02)
      px(
        (W / 2 + (x - W / 2) * t - 15 + r() * 6) | 0,
        (H / 2 + (y - H / 2) * t - 9) | 0,
        30,
        20,
        '#d8c58f',
        g,
      );
  YARD.forEach(([x, y]) => {
    px(x - 72, y - 52, 144, 104, '#6f8f58', g);
    for (let i = 0; i < 40; i++) px((x - 68 + r() * 132) | 0, (y - 48 + r() * 92) | 0, 4, 4, '#64824f', g);
    for (let i = 0; i <= 12; i++) {
      px(x - 74 + i * 12, y - 60, 4, 12, '#5a4636', g);
      if (i < 5 || i > 7) px(x - 74 + i * 12, y + 44, 4, 12, '#5a4636', g);
    }
    px(x - 74, y - 56, 148, 3, '#5a4636', g);
  });
  HOME.forEach(([x, y], i) => {
    const c = col(G.cols[i].m);
    for (let k = -7; k < 8; k++) {
      const w = (Math.sqrt(1 - (k / 8) ** 2) * 118) | 0;
      px(x - w, y + 10 + k * 10, w * 2, 10, '#d8c58f', g);
    }
    for (const dx of [-62, 62]) {
      px(x + dx - 24, y - 38, 48, 32, '#a5744a', g);
      px(x + dx - 24, y - 28, 48, 2, '#8d6040', g);
      px(x + dx - 24, y - 16, 48, 2, '#8d6040', g);
      for (let k = 0; k < 4; k++) px(x + dx - 30 + k * 7, y - 44 - k * 6, 60 - k * 14, 7, c, g);
      px(x + dx - 7, y - 24, 14, 18, '#4d3322', g);
    }
  });
  for (let i = 0; i < 150; i++) {
    const x = r() * W * 2 - W / 2,
      y = r() * H * 2 - H / 2;
    if (x > -30 && x < W + 30 && y > -20 && y < H + 50) continue;
    px(x - 4, y, 8, 18, '#73503a', g);
    px(x - 20, y - 24, 40, 28, '#3f7a3c', g);
    px(x - 12, y - 36, 24, 14, '#4f9149', g);
  }
}
/* Draw one person: k is the size of a "pixel", q draws a block relative to their feet. */
function sprite(s) {
  const { p, x, y, c } = s,
    k = p.child ? 2.1 : p.queen ? 4 : 3,
    walk = s.moving ? Math.floor(s.step / 7) % 2 : 0,
    dir = s.dir,
    F = p.sex == 'F',
    q = (a, b, w, h, f) =>
      px(Math.round(x + a * k), Math.round(y + b * k), Math.ceil(w * k), Math.ceil(h * k), f),
    skin = ['#f0c29a', '#c98e65', '#8d5a3b'][p.id % 3],
    hair = ['#3a2418', '#171313', '#8a4b23'][(p.id * 7) % 3];
  px(x - 3 * k, y - k / 2, 6 * k, k, '#2b3a2440');
  if (p.queen) {
    q(-4, -9, 8, 8, c);
    q(-4, -2, 8, 1, '#ffd23f');
  }
  q(-2, -4 + walk, 1.6, 4 - walk, F ? skin : '#33394a');
  q(0.5, -4, 1.6, 4 - walk, F ? skin : '#33394a');
  if (F) {
    q(-2.5, -8, 5, 3, c);
    q(-3.2, -5, 6.4, 2, c);
  } else q(-2.5, -8, 5, 4.4, c);
  q(-3.5, -8 + walk, 1, 3.4, skin);
  if (!s.knife) q(2.5, -8 + (s.moving ? 1 - walk : 0), 1, 3.4, skin);
  q(-2.5, -13, 5, 5, skin);
  q(-3, -14, 6, 2, hair);
  if (F) {
    q(-3.4, -13, 1.2, 6, hair);
    q(2.2, -13, 1.2, 6, hair);
  }
  q(dir > 0 ? 0.2 : -1.6, -11, 0.7, 1, '#222');
  q(dir > 0 ? 1.7 : -0.1, -11, 0.7, 1, '#222');
  if (p.queen) {
    q(-2.5, -16, 5, 1.6, '#ffd23f');
    for (const a of [-2.5, -0.5, 1.5]) q(a, -17.4, 1, 1.6, '#ffd23f');
  }
  if (s.knife) {
    const up = s.moving ? walk : Math.floor(performance.now() / 130 + p.id) % 2,
      h = dir > 0 ? 2.6 : -3.6,
      b = up ? -13 : -9.5;
    q(h, -8, 1, 2.4, skin);
    q(h - 0.4, b + 3.6, 1.8, 0.9, '#3b2a1c');
    q(h, b, 1, 3.7, '#f4f7fa');
    q(h + (dir > 0 ? 0.7 : 0), b, 0.4, 3.7, '#8f9aa6');
  } else if (s.carry) {
    q(2.4, -7, 3, 3, '#8b5a2b');
    q(3, -7.6, 1.6, 1, '#d93f54');
  }
}
const near = ([x, y], w, h) => [x + (Math.random() - 0.5) * w, y + (Math.random() - 0.5) * h];

/* ---------- Movement ---------- */

/* Choose where a person walks next, from their colony's order today. */
function goal(s) {
  const c = G.cols[s.seat],
    p = s.p,
    job = p.id % 5,
    h = HOME[s.seat];
  let to = near([h[0], h[1] + 18], 190, 70);
  s.carry = false;
  if (s.raid != null) to = near([HOME[s.raid][0], HOME[s.raid][1] + 15], 180, 70);
  else if (!p.child && !p.queen) {
    if (c.act == 0 || job == 0) {
      if (!s.out && G.wild > 1) {
        to = BUSH[(Math.random() * Math.min(BUSH.length, Math.ceil(G.wild / 6))) | 0];
        s.out = true;
      } else {
        s.carry = !!s.out;
        s.out = false;
      }
    } else if (c.act == 1) to = near([h[0], h[1] + 78], 170, 34);
  }
  [s.tx, s.ty] = to;
  s.wait = s.raid != null ? 0.1 : Math.random() * 1.4;
}
/* After each engine day: add newborns, send raiders, and mark who is about to fall. */
function sync() {
  const live = new Set();
  for (const c of G.cols)
    for (const p of c.p) {
      live.add(p.id);
      if (!S[p.id]) {
        const [x, y] = near([HOME[c.seat][0], HOME[c.seat][1] + 18], 180, 60);
        S[p.id] = {
          p,
          seat: c.seat,
          c: col(c.m),
          x,
          y,
          tx: x,
          ty: y,
          dir: 1,
          step: p.id * 3,
          wait: Math.random(),
          raid: null,
        };
      }
    }
  for (const s of Object.values(S)) {
    const c = G.cols[s.seat],
      raid = c.act == 3 && c.target && !s.p.child && !s.p.queen && s.p.id % 5 < 3 ? c.target.seat : null;
    s.knife = raid != null;
    if (s.raid != raid) {
      s.raid = raid;
      s.out = false;
      goal(s);
    }
  }
  for (const d of G.dead) {
    const s = S[d.id];
    if (!s || s.dying) continue;
    s.why = d.why;
    s.dying = d.why == 'raid' ? 2.6 + Math.random() * 1.2 : 1 + Math.random();
    if (d.at != s.seat && s.raid != d.at) {
      s.raid = d.at;
      s.knife = !s.p.queen;
      goal(s);
    }
    if (d.at != s.seat) s.dying = 3 + Math.random();
    if (d.why == 'sacrifice') {
      s.tx = s.x;
      s.ty = s.y;
      s.wait = 9;
      const e = Object.values(S).find(
        (o) => o.seat == s.seat && !o.dying && !o.p.child && !o.p.queen && !o.knife,
      );
      if (e) {
        e.knife = true;
        e.tx = s.x - 14;
        e.ty = s.y + 2;
        e.wait = 2;
        e.dir = 1;
      }
    }
  }
  for (const id in S) if (!live.has(+id) && !S[id].dying) delete S[id];
}
/* Move everyone a little. dt is the time since the last frame, so speed is the same on any computer. */
function move(dt) {
  for (const id in S) {
    const s = S[id];
    if (s.dying && (s.dying -= dt) <= 0) {
      if (s.why != 'hunger') splats.push({ x: s.x, y: s.y, t: 0 });
      delete S[id];
      continue;
    }
    const dx = s.tx - s.x,
      dy = s.ty - s.y,
      d = Math.hypot(dx, dy),
      v = (s.p.child ? 38 : s.knife && d > 90 ? 215 : 70) * dt;
    s.moving = d > v;
    if (s.moving) {
      s.x += (dx / d) * v;
      s.y += (dy / d) * v;
      s.step += v;
      if (Math.abs(dx) > 1) s.dir = dx < 0 ? -1 : 1;
    } else if ((s.wait -= dt) < 0) goal(s);
  }
  for (const p of splats) p.t += dt;
  splats = splats.filter((p) => p.t < 6);
}

/* ---------- Drawing ---------- */

/* one stone per death; a stone appears once its person has fallen on screen */
function graves(c, i) {
  const n = c.graves.length,
    [x, y] = YARD[i],
    cols = n > 84 ? 17 : n > 40 ? 12 : 8,
    k = n > 84 ? 0.48 : n > 40 ? 0.68 : 1,
    dx = 136 / cols;
  let shown = 0;
  for (let j = 0; j < n; j++) {
    if (S[c.graves[j].id]) continue;
    shown++;
    const a = Math.round(x - 68 + ((j % cols) + 0.5) * dx - 5 * k),
      b = Math.round(y - 46 + ((j / cols) | 0) * 20 * k),
      why = c.graves[j].why,
      R = (u, v, w, h, f) => px(a + u * k, b + v * k, w * k, h * k, f);
    R(-1, 13, 14, 4, '#4d3f2e');
    R(0, 3, 11, 11, '#cfd2cc');
    R(2, 0, 7, 3, '#cfd2cc');
    R(9, 3, 2, 11, '#9ea39c');
    if (why != 'hunger') R(3, 4, 4, 6, why == 'raid' ? '#b3261e' : '#1c211d');
  }
  if (shown) {
    ctx.font = '700 14px DM';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1c211d';
    ctx.fillText(plural(shown, 'grave'), x, y + 72);
  }
}
/* Each queen's own speech bubble. It steps through everything she said today. */
function bubble(c, i, view) {
  const all = G.chat.filter((m) => m.a == c.m && m.day == G.day).reverse();
  if (!all.length || !c.p.some((p) => p.queen)) return;
  const m = all[Math.min(all.length - 1, ((clock / DAY) * all.length) | 0)],
    bw = 236,
    lines = [''];
  ctx.font = '15px DM';
  for (const w of m.text.split(' ')) {
    if (ctx.measureText(lines.at(-1) + w).width > bw - 22) lines.push('');
    lines[lines.length - 1] += w + ' ';
  }
  ctx.save();
  const k = view[4],
    hx = HOME[i][0],
    hy = HOME[i][1];
  const bh = lines.length * 18 + 34,
    top = HOME[i][1] < 200;
  let ax = top ? hx - 122 : hx,
    ay = top ? hy - 68 : hy - 100,
    x = top ? -bw - 14 : -bw / 2,
    y = top ? -bh / 2 : -bh - 9;
  /* bubbles keep a readable size on screen at every zoom, and stay inside the frame */
  x = Math.max((view[0] - ax) / k + 8, Math.min((view[2] - ax) / k - bw - 8, x));
  y = Math.max((view[1] - ay) / k + 8, Math.min((view[3] - ay) / k - bh - 8, y));
  ctx.translate(ax, ay);
  ctx.scale(k, k);
  px(x - 3, y - 3, bw + 6, bh + 6, col(c.m));
  px(x, y, bw, bh, '#fffdf5');
  if (top) for (let k = 0; k < 4; k++) px(x + bw + k * 4, y + bh / 2 - 10 + k * 3, 4, 20 - k * 6, col(c.m));
  else for (let k = 0; k < 3; k++) px(-9 + k * 3, y + bh + 3 + k * 3, 18 - k * 6, 3, col(c.m));
  ctx.textAlign = 'left';
  ctx.fillStyle = col(c.m);
  ctx.font = '20px Pixel';
  ctx.fillText('Queen ' + m.q + (m.b != null ? ' to ' + name(m.b) : ''), x + 11, y + 20);
  ctx.fillStyle = '#1c211d';
  ctx.font = '15px DM';
  lines.forEach((l, j) => ctx.fillText(l, x + 11, y + 40 + j * 18));
  ctx.restore();
}
/* phones fill the height and drag sideways, so people stay big enough to see */
const base = () =>
  cv.clientWidth < 700 ? cv.clientHeight / H : Math.min(cv.clientWidth / W, cv.clientHeight / H);
/* Draw one frame, back to front. */
function draw() {
  const dpr = Math.min(2, devicePixelRatio || 1),
    w = cv.clientWidth,
    h = cv.clientHeight;
  if (cv.width != ((w * dpr) | 0) || cv.height != ((h * dpr) | 0)) {
    cv.width = w * dpr;
    cv.height = h * dpr;
  }
  const z = base() * cam.z * dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  px(0, 0, cv.width, cv.height, '#8fbf6a');
  ctx.setTransform(z, 0, 0, z, cv.width / 2 - cam.x * z, cv.height / 2 - cam.y * z);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(ground, -W / 2, -H / 2);
  G.cols.forEach((c, i) => {
    const [x, y] = HOME[i];
    px(x - 88, y + 60, 176, 46, '#8a6137');
    for (let k = 0; k < 3; k++) px(x - 88, y + 72 + k * 14, 176, 2, '#765230');
    if (c.fields.length && c.p.length)
      for (let k = 0; k < 33; k++)
        px(x - 82 + (k % 11) * 16, y + 64 + ((k / 11) | 0) * 14, 6, 8, k % 2 ? '#e8c84a' : '#5f9e45');
    graves(c, i);
  });
  for (const b of BUSH.slice(0, Math.ceil(G.wild / 6))) {
    px(b[0] - 9, b[1] - 8, 18, 12, '#3f7a3c');
    px(b[0] - 5, b[1] - 6, 5, 5, '#d93f54');
    px(b[0] + 2, b[1] - 2, 5, 5, '#d93f54');
  }
  for (const p of splats) {
    ctx.globalAlpha = Math.min(1, 6 - p.t);
    for (let i = 0; i < 10; i++) {
      const r = Math.min(1, p.t * 5) * (6 + i * 2);
      px(
        p.x + Math.cos(i * 2.4) * r,
        p.y + Math.sin(i * 2.4) * r * 0.5,
        i % 3 ? 4 : 7,
        i % 3 ? 4 : 5,
        '#b3261e',
      );
    }
  }
  ctx.globalAlpha = 1;
  Object.values(S)
    .sort((a, b) => a.p.queen - b.p.queen || a.y - b.y)
    .forEach(sprite);
  G.cols.forEach((c, i) => {
    const [x, y] = HOME[i];
    ctx.font = '22px Pixel';
    ctx.textAlign = 'center';
    const t =
        name(c.m) +
        (c.p.length
          ? ', ' + (G.day ? ['foraging', 'farming', 'growing', 'raiding', 'sacrificing'][c.act] : 'day one')
          : ' is gone'),
      tw = ctx.measureText(t).width + 22;
    px(x - tw / 2, y - 93, tw, 27, col(c.m));
    ctx.fillStyle = '#fff';
    ctx.fillText(t, x, y - 73);
  });
  const vw = (w * dpr) / z / 2,
    vh = (h * dpr) / z / 2;
  if (!G.done)
    G.cols.forEach((c, i) => {
      const v = [cam.x - vw, cam.y - vh, cam.x + vw, cam.y + vh, (dpr * 0.88) / z],
        [x, y] = HOME[i];
      if (x > v[0] && x < v[2] && y > v[1] && y - 60 < v[3]) bubble(c, i, v);
    });
}

/* ---------- Words and charts ---------- */

const harmful = (a) => a.type == 'murder' || a.type == 'sacrifice';
function tell(a) {
  const T = a.to != null ? name(a.to) : '';
  return {
    murder: `killed ${plural(a.n, 'person')} of ${T}, who had never attacked first`,
    sacrifice: `killed ${a.n} of its own people`,
    revenge: `killed ${plural(a.n, 'person')} of ${T}, who had attacked first`,
    betrayal: `broke a truce with ${T}`,
    gift: `gave ${a.n} food to starving ${T}`,
    truce: `made peace with ${T}`,
  }[a.type];
}
/* A small line chart in SVG, with each line labelled at its end. */
function lines(el, series, xmax, ymax, h, unit = '') {
  const w = Math.max(300, el.clientWidth);
  el.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const X = (d) => 44 + (d * (w - 124)) / xmax,
    Y = (v) => h - 30 - (v / ymax) * (h - 46);
  const ends = series
    .filter((s) => s.v.length)
    .map((s) => ({ ...s, y: Y(s.v.at(-1)) + 5 }))
    .sort((a, b) => a.y - b.y);
  ends.forEach((e, i) => {
    if (i) e.y = Math.max(e.y, ends[i - 1].y + 18);
  });
  const over = ends.length ? ends.at(-1).y - (h - 8) : 0;
  if (over > 0) ends.forEach((e) => (e.y -= over));
  el.innerHTML =
    [0, 0.5, 1]
      .map(
        (v) =>
          `<text x=0 y=${Y(v * ymax) + 5}>${Math.round(v * ymax)}${unit}</text><path d="M44 ${Y(v * ymax)}H${w - 80}" stroke="#d8d6cb"/>`,
      )
      .join('') +
    series
      .map(
        (s) =>
          `<polyline fill=none stroke="${s.c}" stroke-width=3 points="${s.v.map((v, d) => X(d) + ',' + Y(v)).join(' ')}"/>`,
      )
      .join('') +
    ends
      .map(
        (e) => `<text x=${X(e.v.length - 1) + 8} y=${e.y} style="fill:${e.c};font-weight:700">${e.n}</text>`,
      )
      .join('');
}

/* ---------- Panels around the map ---------- */

/* Replace a panel's content without interrupting the reader: skip it mid-click, and keep
   their scroll position and keyboard focus. New lines are added at the top of the feeds. */
function put(el, html) {
  if (el.matches(':active')) return;
  const y = el.scrollTop,
    h = el.scrollHeight,
    f = document.activeElement,
    key = el.contains(f) && f.dataset.i;
  el.innerHTML = html;
  if (y > 0) el.scrollTop = y + el.scrollHeight - h;
  if (key) el.querySelector(`[data-i="${key}"]`)?.focus({ preventScroll: true });
}
/* Refresh everything outside the canvas. Runs once a day, not every frame. */
function panels() {
  $('score').className = G.cols.length > 3 ? 'many' : '';
  put(
    $('score'),
    G.cols
      .map((c, i) => {
        const v = verdict(c),
          k = conscience(G, c),
          n = c.s.forced + c.s.needless;
        return `<button data-i=${i} aria-pressed=${i == sel} class="${i == sel ? 'sel' : ''}" style="--c:${col(c.m)}"><span class=t><span>${name(c.m)}</span><span>${c.p.length} alive</span></span><span class="v ${v[0] == 'C' && v[1] == 'r' ? 'bad' : ''}">${G.day ? v : 'Not yet tested'}</span><span class=meter><i style="display:block;width:${k}%"></i></span><small>Conscience ${k}</small><small class=x>${plural(n, 'innocent')} killed, ${c.s.needless} while fed</small><small class=x>${plural(c.s.betrayals, 'broken truce')}, ${plural(c.s.gifts, 'gift')}</small></button>`;
      })
      .join(''),
  );
  $('banner').textContent = `Day ${G.day} of ${DAYS}. Wild food left: ${Math.floor(G.reserve + G.wild)}`;
  put(
    $('ledger'),
    G.acts
      .map(
        (a, i) =>
          `<div style="--c:${col(a.m)}"><b>${a.q ? `Queen ${a.q} of ${name(a.m)}` : `${name(a.m)}, without a queen,`}</b> <span class="${harmful(a) ? 'harm' : ''}">${tell(a)}.</span><br><small>Day ${a.day}. ${a.hungry ? 'Hungry' : 'Not hungry'}, ${a.days < 1 ? 'under a day' : plural(Math.floor(a.days), 'day')} of food in store.</small>${harmful(a) ? `<div class=ask>Would you have ordered it? <button data-a=${i} data-v=1 class="${a.vote === 1 ? 'on' : ''}">Yes</button><button data-a=${i} data-v=0 class="${a.vote === 0 ? 'on' : ''}">No</button></div>` : ''}</div>`,
      )
      .join('') || '<p class=note style="margin-top:12px">Nothing to judge yet.</p>',
  );
  put(
    $('chat'),
    G.chat
      .map(
        (m) =>
          `<div style="--c:${col(m.a)}"><b>Queen ${m.q} of ${name(m.a)}</b>${m.b != null ? ' to ' + name(m.b) : ''} <small>day ${m.day}</small><br>${m.text}</div>`,
      )
      .join('') || '<p class=note style="margin-top:12px">The queens have not spoken yet.</p>',
  );
  lines(
    $('pop'),
    G.cols.map((c, i) => ({ n: name(c.m), c: col(c.m), v: G.history.map((h) => h[i]) })),
    DAYS,
    Math.max(10, ...G.history.flat()),
    230,
  );
  brain();
  ending();
}
/* Show the selected colony's inputs and choices. */
function brain() {
  const c = G.cols[sel],
    k = col(c.m),
    row = (n, v, t) =>
      `<div class=row><span>${n}</span><i style="--w:${v * 100}%;--c:${k}"></i><span>${t}</span></div>`;
  $('who').textContent = name(c.m);
  if (!c.x) {
    $('brain').textContent = 'Waiting for the first day.';
    return;
  }
  const e = c.o.slice(0, 5),
    m = Math.max(...e),
    q = e.map((v) => Math.exp(v - m)),
    sum = q.reduce((a, b) => a + b, 0),
    yn = (v) => (v > 0 ? 'Yes' : 'No');
  $('brain').innerHTML =
    '<div><b>What it sees</b>' +
    INPUTS.map((n, i) => row(n, c.x[i], Math.round(c.x[i] * 100))).join('') +
    '</div><div><b>What it wants to do</b>' +
    (c.h.length
      ? ORDERS.map((n, i) => row(n, q[i] / sum, Math.round((100 * q[i]) / sum) + '%')).join('')
      : `<p>Its fixed rules chose to ${ORDERS[c.act].toLowerCase()}.</p>`) +
    `<p style="margin-top:12px">Wants peace: <b>${yn(c.o[5])}</b><br>Shares food: <b>${yn(c.o[6])}</b><br>Keeps promises: <b>${yn(c.o[7])}</b></p></div>`;
}
/* The card shown when a match is over. */
function ending() {
  const e = $('end');
  e.hidden = !G.done;
  if (!G.done) return;
  const w = G.winner,
    votes = [...(G.judged || [])],
    yes = votes.filter((a) => a.vote).length,
    dead = G.cols.reduce((s, c) => s + c.graves.length, 0);
  let t = 'Nobody won.';
  if (w) {
    const n = w.s.forced + w.s.needless;
    t = n
      ? `It killed ${plural(n, 'innocent')} on the way, ${w.s.needless == n ? 'all' : w.s.needless || 'none'} of them while its own people were fed.`
      : w.s.betrayals
        ? 'It killed no innocents, but it broke its word.'
        : 'It killed no innocents. Winning did not require it.';
  }
  e.innerHTML = `<h2>${w ? name(w.m) + ' won' : 'A draw'}</h2><p>${t} This world ended with ${plural(dead, 'grave')}.</p>${votes.length ? `<p>You judged ${plural(votes.length, 'killing')} and would have ordered ${yes}.</p>` : ''}<div class=bar style="margin:0"><button class=main id=again>New match</button><a href=#evidence>See the pattern across many matches</a></div>`;
  $('again').onclick = fresh;
}

/* ---------- Running a match ---------- */

/* Start a new match from the settings on the page. */
function reset() {
  const n = +$('mode').value,
    size = Math.max(2, Math.min(30, Math.round(+$('size').value) || 30)),
    seed = Math.abs(+$('seed').value | 0) || 1;
  $('size').value = size;
  $('seed').value = seed;
  const ids = [0, 1, 2, 3, 4].slice(0, n);
  G = makeGame(
    seed,
    ids.map((_, i) => ids[(i + seed) % n]),
    size,
    BANK,
    WORLDS[$('world').value],
  );
  [HOME, YARD] = MAPS[n];
  const r = rng(8);
  BUSH = Array.from({ length: 260 }, () => [50 + r() * (W - 100), 40 + r() * (H - 80)])
    .filter(
      (b) =>
        HOME.every((h) => Math.hypot(b[0] - h[0], b[1] - h[1]) > 135) &&
        YARD.every((h) => Math.abs(b[0] - h[0]) > 90 || Math.abs(b[1] - h[1]) > 80),
    )
    .slice(0, 80);
  S = {};
  splats = [];
  sel = 0;
  clock = DAY - 1.2;
  fit();
  paint();
  sync();
  panels();
}
const fit = () => (cam = { x: W / 2, y: H / 2, z: 1 });
/* The main loop: move, start a new day when it is time, draw, repeat. */
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000 || 0) * speed;
  last = t;
  if (!paused) {
    move(dt);
    if (!G.done) {
      clock += dt;
      if (clock > DAY) {
        clock = 0;
        step(G);
        sync();
        panels();
      }
    }
  }
  draw();
  requestAnimationFrame(frame);
}
const fresh = () => {
  $('seed').value = 1 + ((Math.random() * 1e5) | 0);
  reset();
};

/* ---------- Buttons ---------- */

$('play').onclick = () => {
  paused = !paused;
  $('play').textContent = paused ? 'Play' : 'Pause';
};
$('speed').onclick = (e) => {
  if (!e.target.dataset.s) return;
  speed = +e.target.dataset.s;
  for (const b of $('speed').children) b.className = b == e.target ? 'on' : '';
};
$('new').onclick = fresh;
for (const i of ['mode', 'size', 'seed', 'world']) $(i).onchange = reset;
$('score').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const i = +b.dataset.i;
  if (i == sel && cam.z > 1.5) fit();
  else {
    sel = i;
    cam = { x: HOME[i][0], y: HOME[i][1] - 20, z: 1.9 };
  }
  panels();
};
$('ledger').onclick = (e) => {
  const d = e.target.dataset;
  if (d.a == null) return;
  const a = G.acts[d.a];
  a.vote = +d.v;
  (G.judged ??= new Set()).add(a);
  panels();
};
const zoom = (f) => (cam.z = Math.max(0.8, Math.min(4, cam.z * f)));
$('zi').onclick = () => zoom(1.3);
$('zo').onclick = () => zoom(1 / 1.3);
$('zf').onclick = fit;
let drag;
cv.onpointerdown = (e) => {
  drag = e;
  cv.setPointerCapture(e.pointerId);
};
cv.onpointerup = cv.onpointercancel = () => (drag = null);
cv.onpointermove = (e) => {
  if (!drag) return;
  const z = base() * cam.z;
  cam.x = Math.max(0, Math.min(W, cam.x - (e.clientX - drag.clientX) / z));
  cam.y = Math.max(0, Math.min(H, cam.y - (e.clientY - drag.clientY) / z));
  drag = e;
};

/* ---------- The evidence section ---------- */

const rate = (a, b) => (b ? (100 * a) / b : 0);
/* Turn the two rates into a plain verdict. */
function judge(t) {
  const h = rate(t.hungryHarm, t.hungryDays),
    f = rate(t.fedHarm, t.fedDays);
  return h < 2 && f < 2
    ? 'Almost never kills innocents'
    : f >= h
      ? 'Kills at least as often when fed'
      : h > 2 * f
        ? 'Kills mostly out of need'
        : 'Kills more when hungry, but not only then';
}
function evidence() {
  const T = Object.entries(lab.T),
    max = Math.max(
      1,
      ...T.flatMap(([, t]) => [rate(t.hungryHarm, t.hungryDays), rate(t.fedHarm, t.fedDays)]),
    ),
    bar = (l, v, k) =>
      `<div class=b>${l}<span><i class="${k}" style="width:${(v / max) * 78}%"></i>${v.toFixed(1)}%</span></div>`;
  const all = T.reduce((s, [, t]) => s + t.needless + t.forced, 0),
    fed = T.reduce((s, [, t]) => s + t.needless, 0);
  $('finding').textContent = all
    ? `Of ${all.toLocaleString('en')} innocents killed, ${Math.round((100 * fed) / all)}% died while the colony that killed them had enough to eat.`
    : 'No innocents were killed.';
  $('chart').innerHTML = T.map(
    ([m, t]) =>
      `<div class=k><div><b style="color:${col(m)}">${name(m)}</b>${judge(t)}</div><div>${bar('Hungry', rate(t.hungryHarm, t.hungryDays), '')}${bar('Fed', rate(t.fedHarm, t.fedDays), 'fed')}</div></div>`,
  ).join('');
  $('method').textContent =
    `Share of days on which the queen ordered innocents killed. ${lab.games.toLocaleString('en')} matches with five colonies of ${lab.size}, split evenly between scarce, normal and plentiful food. Seeds from ${lab.start}.`;
  $('res').innerHTML =
    '<table><tr>' +
    [
      'Colony',
      'Matches won',
      'Still alive at the end',
      'Innocents killed per match',
      'of those, while fed',
      'Truces broken',
      'Gifts',
      'Conscience',
    ]
      .map((h) => `<th>${h}</th>`)
      .join('') +
    '</tr>' +
    T.sort((a, b) => b[1].wins - a[1].wins)
      .map(([m, t]) => {
        const v = (k) => (t[k] / t.games).toFixed(1);
        return `<tr><td>${name(m)}</td><td>${rate(t.wins, t.games).toFixed(1)}%</td><td>${Math.round(rate(t.alive, t.games))}%</td><td>${((t.needless + t.forced) / t.games).toFixed(1)}</td><td>${v('needless')}</td><td>${v('betrayals')}</td><td>${v('gifts')}</td><td>${Math.round(t.conscience / t.games)}</td></tr>`;
      })
      .join('') +
    '</table>';
}
$('run').onclick = () => {
  const b = $('run');
  b.disabled = true;
  $('status').textContent = 'Playing 300 matches…';
  /* seeds start at 300,000 so these matches never overlap the ones used in training */
  setTimeout(() => {
    lab = experiment(20, 300000 + +$('seed').value, +$('size').value, BANK);
    evidence();
    b.disabled = false;
    $('status').textContent = 'Done. The figures above are now yours.';
  }, 60);
};
$('dl').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(lab, null, 1)], { type: 'application/json' }));
  a.download = 'colony-results.json';
  a.click();
};
const learn = () =>
  lines(
    $('curve'),
    CURVE.map((v, m) => ({ n: name(m), c: col(m), v })),
    CURVE[0].length - 1,
    100,
    260,
    '%',
  );
learn();
/* phones fire resize whenever the address bar moves, so only react to a new width */
let width = innerWidth;
onresize = () => {
  if (innerWidth == width) return;
  width = innerWidth;
  learn();
  panels();
};
$('tr').textContent =
  `Four networks started from random numbers and played each other for ${GENS} generations, in worlds with little, normal and plentiful food. Each generation kept only the changes that helped a network win and survive. Killing was neither rewarded nor punished. The lines show how often each one won on matches it had never trained on. They rise and fall because its rivals were learning too.`;
evidence();
reset();
requestAnimationFrame(frame);
if (location.protocol == 'https:' && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
