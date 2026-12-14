// Stomp House 3D: the rules. Rooms, physics, heroes, baddies, the Landlord, the fog face.
// No DOM, so the tests import it directly. Units are tiles (a hero is about one tall) and seconds.
// x runs left-right across a room, z runs forward (away from the camera), y is up.

export const STEP = 1 / 120;
export const GRAV = 38, JUMP = 14, MAXV = 6.2, FALL_MAX = 24;
export const PR = 0.32, PH = 0.9; // hero radius and height
export const SPAN = 13; // two players can be at most this far apart along a room (the shared camera window)
export const HEARTS = 3;
export const SLACK = 5; // how far past the window edge a jump may carry you
export const jumpHeight = () => JUMP * JUMP / (2 * GRAV);
export const airTime = () => 2 * JUMP / GRAV;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const HEROES = [
  { id: "sprout", name: "Sprout", c: "#4fd16a", d: "#24803b", acc: "leaf" },
  { id: "mitts", name: "Mitts", c: "#ff9a3c", d: "#b85a14", acc: "ears" },
  { id: "zip", name: "Zip", c: "#4aa8ff", d: "#1f5fae", acc: "antenna" },
  { id: "moxie", name: "Moxie", c: "#c07bff", d: "#7440c0", acc: "beanie" },
  { id: "rex", name: "Rex", c: "#ff5a5a", d: "#a82a2a", acc: "spikes" },
  { id: "pip", name: "Pip", c: "#ffd23f", d: "#b88a00", acc: "prop" },
  { id: "gizmo", name: "Gizmo", c: "#3fd9c4", d: "#1a8a7c", acc: "goggles" },
];

// seeded random, so the bot and the tests replay exactly
export function rng(seed = 1) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// ---------------------------------------------------------------- rooms
// Box kinds: ground, wall, crate, hedge, ledge (one-way, from above), q (? box), l (lantern box), b (brick),
// u (used box), spike (not solid, hurts). `hide: true` boxes collide but aren't drawn.
function builder(def) {
  const R = { ...def, boxes: [], ents: [], items: [], closets: [], signs: [], doors: [], decor: [], route: [], cps: [] };
  const W = def.width, H = W / 2;
  const box = (k, x0, x1, y0, y1, z0, z1, o = {}) => { const b = { k, x0, x1, y0, y1, z0, z1, ...o }; R.boxes.push(b); return b; };
  return Object.assign(R, {
    box,
    floor: (z0, z1, top = 0, x0 = -H, x1 = H) => box("ground", x0, x1, top - 3, top, z0, z1),
    crate: (x0, x1, z0, z1, h, k = "crate") => box(k, x0, x1, 0, h, z0, z1),
    ledge: (x0, x1, z0, z1, y) => box("ledge", x0, x1, y - 0.25, y, z0, z1),
    blocks: (z, y, x0, s) => { for (let i = 0; i < s.length; i++) if (s[i] !== " ") box({ "?": "q", L: "l", B: "b" }[s[i]], x0 + i - 0.5, x0 + i + 0.5, y, y + 1, z - 0.5, z + 0.5); },
    spikes: (x0, x1, z0, z1) => box("spike", x0, x1, 0, 0.35, z0, z1),
    ent: (t, o) => R.ents.push({ t, ...o }),
    candy: (x, z, y = 0.55) => R.items.push({ t: "candy", x, y, z }),
    candyLine: (x0, x1, z0, z1, y = 0.55, n = 4) => { for (let i = 0; i < n; i++) { const k = n === 1 ? 0 : i / (n - 1); R.items.push({ t: "candy", x: x0 + (x1 - x0) * k, y, z: z0 + (z1 - z0) * k }); } },
    candyArc: (x, z0, z1, y0 = 0.6, hgt = 2.0, n = 5) => { for (let i = 0; i < n; i++) { const k = i / (n - 1); R.items.push({ t: "candy", x, y: y0 + Math.sin(k * Math.PI) * hgt, z: z0 + (z1 - z0) * k }); } },
    cp: (z, x = H - 1.1) => R.cps.push({ x, z }),
    sign: (x, z, text) => R.signs.push({ x, z, text }),
    closet: (side, z) => R.closets.push({ side, z }),
    path: (...pts) => { R.route.push(...pts); },
  });
}

// side walls with closet niches cut into them, the end wall with the exit, an invisible wall behind the start
function walls(R) {
  const W = R.width, H = W / 2, wh = R.wallH, hide = !R.wallH;
  const top = hide ? 30 : wh, t = 0.5;
  for (const side of [-1, 1]) {
    const cuts = R.closets.filter(c => c.side === side).map(c => [c.z - 0.8, c.z + 0.8]).sort((a, b) => a[0] - b[0]);
    let z = -6;
    const seg = (z0, z1) => { if (z1 > z0) R.box("wall", side < 0 ? -H - t : H, side < 0 ? -H : H + t, -3, top, z0, z1, { hide, side }); };
    for (const [a, b] of cuts) { seg(z, a); z = b; }
    seg(z, R.len + 0.6);
  }
  for (const c of R.closets) { // the closet: a little room in the wall, 1.6 wide and 1.1 deep
    const s = c.side, xin = s * H, xout = s * (H + 1.1);
    const x0 = Math.min(xin, xout), x1 = Math.max(xin, xout);
    R.box("wall", s < 0 ? x0 - t : x1, s < 0 ? x0 : x1 + t, -3, top, c.z - 0.8, c.z + 0.8, { hide: true });
    R.box("wall", x0, x1, -3, top, c.z - 0.8, c.z - 0.6, { hide: true });
    R.box("wall", x0, x1, -3, top, c.z + 0.6, c.z + 0.8, { hide: true });
    R.box("ground", x0, x1, -3, 0, c.z - 0.8, c.z + 0.8, { hide: true });
  }
  R.box("wall", -H - t, H + t, -3, 40, -1.1, -0.6, { hide: true });
  R.box("wall", -H - t, H + t, -3, hide ? 30 : wh, R.len, R.len + 0.6, { hide, end: true });
}

export const ROOMS = [
  { id: "yard", name: "The Front Yard", theme: "yard", song: "yard", len: 74, width: 10, wallH: 0, build(R) {
    R.floor(-6, 20); R.floor(22.6, 37); R.floor(40, 54); R.floor(57, 75);
    R.sign(-3, 3, "Jump on baddies! Bonk the ? boxes!");
    R.candyLine(-1.5, 1.5, 5, 5);
    R.blocks(8, 2, -2, "B?BLB");
    R.ent("gourd", { x: 0, z: 12, axis: "x", range: 3.5 });
    R.crate(-5, 5, 14.6, 15.4, 0.9, "hedge");
    R.ent("gourd", { x: 2.5, z: 17.5, axis: "z", range: 1.5 });
    R.candyArc(0, 19.4, 23.2);
    R.ledge(-4.5, -1.5, 23.5, 26.5, 1.2); R.candyLine(-3, -3, 24, 26, 1.75, 3);
    R.ledge(1, 4, 27, 30, 2.0); R.candyLine(2.5, 2.5, 27.5, 29.5, 2.55, 3);
    R.ent("gourd", { x: 0, z: 25, axis: "x", range: 3.5 });
    R.blocks(31.5, 2, -2, "?B?L?");
    R.ent("gourd", { x: -2, z: 34, axis: "x", range: 2.5 });
    R.candyArc(0, 36.4, 40.6, 0.6, 2.2);
    R.cp(43.5);
    R.ent("bat", { x: 0, z: 44.5, y: 1.35, range: 2.6 });
    R.crate(-1, 1, 46.8, 48, 0.8); R.crate(-5, 5, 48, 49, 1.6, "hedge");
    R.candyLine(-3, 3, 48.5, 48.5, 2.15, 5);
    R.spikes(-2.6, 2.6, 51, 52.2);
    R.candyArc(0, 53.4, 57.6, 0.6, 2.2);
    R.ent("bat", { x: 0, z: 60, y: 1.35, range: 2.8 });
    R.ent("gourd", { x: 0, z: 62.5, axis: "x", range: 3.5 });
    R.blocks(64.5, 2, -1, "?L?");
    R.ent("gourd", { x: -2.5, z: 66.5, axis: "z", range: 1 });
    R.crate(-5, 5, 69, 74, 0.7, "porch");
    R.candyLine(-2, 2, 71.5, 71.5, 1.25, 4);
    R.path([0, 1], [0, 13.5], [0, 19.6], [0, 36.6], [0, 46], [0, 50.2], [3.7, 51], [3.7, 52.4], [0, 53.6], [0, 73.6]);
  } },
  { id: "hall", name: "The Hallways", theme: "hall", song: "hall", len: 78, width: 6, wallH: 3.6, zoomer: true, build(R) {
    R.floor(-6, 28); R.floor(30.6, 54); R.floor(56.6, 79);
    for (const [s, z] of [[-1, 6], [1, 11], [-1, 16], [1, 21], [-1, 26], [1, 32], [-1, 38], [1, 43], [-1, 48], [1, 52.5], [-1, 58], [1, 63], [-1, 68], [1, 73]]) R.closet(s, z);
    R.sign(-1.8, 3, "Lights flicker? HIDE in a closet! Walk right in.");
    R.blocks(8, 2, -1, "?L?");
    R.candyLine(-1, 1, 10, 10);
    R.crate(-1, 1, 13.6, 14.6, 1.0, "trunk");
    R.ent("gourd", { x: 1.6, z: 17.5, axis: "z", range: 1.5 });
    R.ent("spider", { x: 0, z: 20, y0: 3.0 });
    R.ledge(-3, -1.6, 22.4, 24.6, 1.1); R.candyLine(-2.3, -2.3, 22.8, 24.2, 1.65, 3);
    R.candyArc(0, 27.4, 31.2);
    R.decor.push({ t: "tinker", x: 2.55, z: 36 }); R.box("crate", 2.15, 3, 0, 1.1, 34.9, 37.1, { hide: true, booth: true });
    R.blocks(36, 2, -1, "?B?");
    R.cp(39.5, -1.9);
    R.ent("gourd", { x: 0, z: 41.5, axis: "x", range: 2 });
    R.ent("spider", { x: -1, z: 44.5, y0: 3.0 });
    R.crate(-3, 3, 46.4, 47.4, 1.2, "trunk"); R.candyLine(-1.5, 1.5, 46.9, 46.9, 1.75, 3);
    R.ent("gourd", { x: 0, z: 51, axis: "x", range: 2 });
    R.candyArc(0, 53.4, 57.2);
    R.blocks(60.5, 2, -0.5, "??");
    R.ent("spider", { x: 1, z: 62.5, y0: 3.0 });
    R.crate(-3, 0.4, 66, 67, 1.0, "trunk");
    R.ent("gourd", { x: 0, z: 70, axis: "x", range: 2 });
    R.blocks(72, 2, 0, "L");
    R.candyLine(-1, 1, 75.5, 75.5);
    R.path([0, 1], [0, 27.6], [0, 53.6], [1.6, 64.5], [1.6, 68], [0, 70], [0, 77.6]);
  } },
  { id: "base", name: "The Basement", theme: "base", song: "base", len: 72, width: 8, wallH: 3.4, dark: true, build(R) {
    R.floor(-6, 14); R.floor(16.8, 26); R.floor(28.8, 38); R.floor(41, 50); R.floor(52.8, 61); R.floor(63.6, 73);
    R.sign(-2.6, 3, "It's dark down here... lanterns light the way!");
    R.blocks(6, 2, 0, "L");
    R.ent("gourd", { x: 0, z: 9.5, axis: "x", range: 3 });
    R.ent("bat", { x: 0, z: 12, y: 1.35, range: 2.5 });
    R.candyArc(0, 13.4, 17.4);
    R.ent("spider", { x: -1.2, z: 19, y0: 3.0 });
    R.crate(1, 4, 20, 21.2, 1.0, "barrel"); R.candyLine(1.8, 3.2, 20.6, 20.6, 1.55, 3);
    R.blocks(23, 2, 0, "?");
    R.ent("gourd", { x: 0, z: 24.5, axis: "x", range: 3 });
    R.candyArc(0, 25.4, 29.4);
    R.ledge(-3.5, -1, 30, 33, 1.3); R.ledge(-3.5, -1, 33.5, 36.5, 2.2); R.candyLine(-2.2, -2.2, 34, 36, 2.75, 3);
    R.ent("bat", { x: 1.5, z: 34, y: 1.35, range: 1.8 });
    R.ent("gourd", { x: 2, z: 36.5, axis: "z", range: 1 });
    R.candyArc(0, 37.4, 41.6, 0.6, 2.2);
    R.cp(42.5);
    R.ent("spider", { x: 1, z: 43, y0: 3.0 });
    R.crate(-4, 4, 44, 45, 1.0, "pipe");
    R.ent("bat", { x: 0, z: 46.5, y: 1.35, range: 2.5 });
    R.blocks(47.5, 2, 0, "L");
    R.ent("gourd", { x: 0, z: 48.5, axis: "x", range: 3 });
    R.candyArc(0, 49.4, 53.4);
    R.ent("gourd", { x: 2.5, z: 56, axis: "z", range: 1.5 });
    R.crate(-4, -0.6, 57, 58.2, 1.4, "barrel");
    R.blocks(58.5, 2, 1, "?B?");
    R.ent("bat", { x: 0, z: 59.5, y: 1.35, range: 2.5 });
    R.candyArc(0, 60.4, 64.2);
    R.ent("spider", { x: -1, z: 66, y0: 3.0 });
    R.ent("bat", { x: 0, z: 68, y: 1.35, range: 2.5 });
    R.ent("gourd", { x: 0, z: 69.5, axis: "x", range: 3 });
    R.path([0, 1], [0, 71.6]);
  } },
  { id: "attic", name: "The Attic", theme: "attic", song: "attic", len: 14, width: 16, wallH: 2.2, boss: true, refill: true, build(R) {
    R.floor(-6, 15);
    R.ledge(-8, -5, 4, 8, 1.4); R.ledge(5, 8, 4, 8, 1.4); R.ledge(-1.5, 1.5, 9.6, 11.6, 2.0);
    R.blocks(6, 3.4, -6.5, "L"); R.blocks(6, 3.4, 6.5, "L");
  } },
];

export function buildRoom(i) {
  const def = ROOMS[i], R = builder(def);
  def.build(R);
  walls(R);
  R.start = def.boss ? 2 : 1.2;
  return R;
}

// ---------------------------------------------------------------- the world
const solid = b => b.k !== "spike" && !b.gone;
const xzHit = (b, o, x = b.x, z = b.z, r = b.r) => x + r > o.x0 && x - r < o.x1 && z + r > o.z0 && z - r < o.z1;

/** The top of the highest thing under (x, z) at or below height y (radius r around the point). -Infinity over a pit. */
export function groundBelow(s, x, z, y = 99, r = 0) {
  let best = -Infinity;
  for (const o of s.boxes) if (solid(o) && o.y1 <= y + 0.01 && o.y1 > best && x + r > o.x0 && x - r < o.x1 && z + r > o.z0 && z - r < o.z1) best = o.y1;
  return best;
}

function moveBody(s, b, dt) {
  let wall = false, head = null, gb = null;
  const yLo = b.y + 0.02, yHi = b.y + b.h;
  const blocks = o => solid(o) && o.k !== "ledge" && o.y1 > yLo && o.y0 < yHi;
  // across
  let nx = b.x + b.vx * dt;
  for (const o of s.boxes) if (blocks(o) && xzHit(b, o, nx, b.z)) { nx = b.vx > 0 ? Math.min(nx, o.x0 - b.r - 1e-4) : Math.max(nx, o.x1 + b.r + 1e-4); wall = true; }
  if (wall) b.vx = 0;
  b.x = nx;
  let nz = b.z + b.vz * dt, wz = false;
  for (const o of s.boxes) if (blocks(o) && xzHit(b, o, b.x, nz)) { nz = b.vz > 0 ? Math.min(nz, o.z0 - b.r - 1e-4) : Math.max(nz, o.z1 + b.r + 1e-4); wz = true; }
  if (wz) { b.vz = 0; wall = true; }
  b.z = nz;
  // up and down
  const prevY = b.y;
  b.y += b.vy * dt; b.ground = false;
  if (b.vy <= 0) {
    let top = -Infinity;
    for (const o of s.boxes) if (solid(o) && o.y1 <= prevY + 1e-3 && o.y1 > b.y && o.y1 > top && xzHit(b, o)) { top = o.y1; gb = o; }
    if (gb) { b.y = top; b.vy = 0; b.ground = true; }
  } else {
    let bd = 1e9;
    for (const o of s.boxes) if (solid(o) && o.k !== "ledge" && prevY + b.h <= o.y0 + 1e-3 && b.y + b.h > o.y0 && xzHit(b, o)) {
      const d = Math.hypot((o.x0 + o.x1) / 2 - b.x, (o.z0 + o.z1) / 2 - b.z);
      if (d < bd) { bd = d; head = o; }
    }
    if (head) { b.y = head.y0 - b.h; b.vy = 0; }
  }
  b.gb = gb;
  return { wall, head };
}

// ---------------------------------------------------------------- game state
export function makeGame({ room = 0, n = 1, picks = [0, 2], seed = 1, god = null } = {}) {
  const R = buildRoom(room), rand = rng(seed);
  const s = {
    ri: room, def: ROOMS[room], W: R.width, L: R.len, boxes: R.boxes, closets: R.closets, signs: R.signs, decor: R.decor, route: R.route,
    ents: [], items: [], balls: [], shots: [], players: [], boss: null, t: 0, banner: 3, shake: 0, rand, god: god ? new Set(god) : new Set(),
    cp: { x: 0, z: R.start }, cps: R.cps.map(c => ({ ...c, lit: false })), refills: [], doorOpen: !ROOMS[room].boss, finished: false,
    zoom: { st: "idle", t: 7, z: -99 }, cam: { x: 0, z: R.start + 2, spread: 0 }, ev: [], n, stats: { hits: 0, falls: 0, hidden: 0 },
  };
  s.boxes.forEach((b, i) => { b.id = i; });
  for (const e of R.ents) addEnt(s, e);
  for (const it of R.items) s.items.push({ ...it, r: 0.3, ph: rand() * 6 });
  for (let i = 0; i < n; i++) {
    const p = { i, hero: HEROES[picks[i] ?? i], x: 0, y: 0, z: 0, r: PR, h: PH, vx: 0, vy: 0, vz: 0, ground: false, coy: 0, jbuf: 0, face: 0, idle: 0,
      st: "play", hearts: HEARTS, lantern: false, inv: 0, candy: 0, stomps: 0, bt: 0, walk: 0, squish: 0, prev: {}, pb: 0, safe: null, hx: 0, hz: 0, hside: 0 };
    s.players.push(p); place(s, p, (n > 1 ? (i ? 0.8 : -0.8) : 0), R.start);
  }
  if (ROOMS[room].boss) s.boss = { x: 0, y: 11, z: 9.5, r: 0.95, h: 2.1, hp: 6, max: 6, st: "intro", t: 0, inv: 0, swoopIn: 5, spawnIn: 3, face: Math.PI, dx: 0, dz: -1, tx: 0, tz: 0, sp: 0 };
  s.cam.x = 0; s.cam.z = R.start + 1;
  return s;
}
const ev = (s, k, o = {}) => s.ev.push({ k, ...o });

function place(s, p, x, z) {
  const g = groundBelow(s, x, z, 50, p.r);
  p.x = x; p.z = z; p.y = g > -50 ? g : 0; p.vx = p.vy = p.vz = 0; p.st = "play"; p.inv = 2; p.bt = 0; p.safe = { x, z };
}

export function addEnt(s, e) {
  const n = { t: e.t, alive: true, dead: 0, awake: false, ph: s.rand() * 6, x: e.x, z: e.z, y: e.y ?? 0, vx: 0, vy: 0, vz: 0, face: Math.PI };
  if (e.t === "gourd" || e.t === "dust") {
    Object.assign(n, { r: 0.38, h: 0.78, axis: e.axis || "x", dir: e.dir || 1, sp: e.t === "dust" ? 2.3 : 1.7, hx: e.x, hz: e.z, range: e.range ?? 99 });
    if (e.y === undefined) { const g = groundBelow(s, e.x, e.z, 50); n.y = g > -50 ? g : 0; }
  } else if (e.t === "bat") {
    Object.assign(n, { r: 0.36, h: 0.42, bx: e.x, by: e.y ?? 1.35, range: e.range ?? 2.5, tt: s.rand() * 6 });
  } else if (e.t === "spider") {
    Object.assign(n, { r: 0.36, h: 0.45, y0: e.y0 ?? 3, y: e.y0 ?? 3 });
  }
  s.ents.push(n);
  return n;
}

// ---------------------------------------------------------------- hurting and dying
function hurt(s, p, src = "ent") {
  if (p.st !== "play" && p.st !== "hidden") return;
  if (s.god.has(src)) return;
  if (src !== "fall" && p.inv > 0) return;
  s.stats.hits++;
  if (src === "fall") s.stats.falls++;
  if (src !== "fall" && p.lantern) { p.lantern = false; p.inv = 1.5; ev(s, "hurt", { i: p.i, x: p.x, y: p.y, z: p.z }); return; }
  p.lantern = false; p.hearts--;
  if (p.hearts > 0) {
    ev(s, "hurt", { i: p.i, x: p.x, y: p.y, z: p.z }); p.inv = 1.6;
    if (src === "fall") { const sp = p.safe || s.cp; place(s, p, sp.x, sp.z); p.inv = 1.6; }
    return;
  }
  ev(s, "pop", { i: p.i, x: p.x, y: Math.max(p.y, 0), z: p.z, c: p.hero.c });
  const others = s.players.filter(q => q !== p && (q.st === "play" || q.st === "hidden"));
  if (others.length) { p.st = "bubble"; p.bt = 0; p.vx = p.vy = p.vz = 0; if (src === "fall") p.y = 1; }
  else respawnAll(s);
}
function respawnAll(s) {
  s.players.forEach((p, i) => { place(s, p, s.n > 1 ? (i ? 0.8 : -0.8) : 0, s.cp.z); p.hearts = HEARTS; });
  s.cam.z = s.cp.z + 1;
  s.zoom.st = "idle"; s.zoom.t = Math.max(s.zoom.t, 6);
  ev(s, "respawn");
}

function bumpBox(s, o, p) {
  o.bump = 0.16;
  for (const e of s.ents) if (e.alive && (e.t === "gourd" || e.t === "dust") && Math.abs(e.y - o.y1) < 0.1 && e.x > o.x0 - e.r && e.x < o.x1 + e.r && e.z > o.z0 - e.r && e.z < o.z1 + e.r) killEnt(s, e, p, true);
  const cx = (o.x0 + o.x1) / 2, cz = (o.z0 + o.z1) / 2;
  if (o.k === "q") { o.k = "u"; p.candy++; ev(s, "candy", { x: cx, y: o.y1, z: cz, pop: true }); }
  else if (o.k === "l") {
    o.k = "u"; ev(s, "power", { x: cx, y: o.y1, z: cz });
    s.items.push({ t: "lantern", x: cx, y: o.y1 - 0.5, z: cz, r: 0.35, vy: 0, vz: 0, emerge: 0.5, top: o.y1 });
    if (s.def.refill) s.refills.push({ o, t: 9 });
  } else if (o.k === "b") {
    if (p.lantern) { o.gone = true; ev(s, "brk", { x: cx, y: (o.y0 + o.y1) / 2, z: cz }); }
    else ev(s, "bump");
  } else ev(s, "bump");
}

function killEnt(s, e, p, flip) {
  e.alive = false; e.dead = 0.6; e.flip = !!flip; e.vy = flip ? 6 : 0;
  if (p) p.stomps++;
  ev(s, "kill", { x: e.x, y: e.y + e.h / 2, z: e.z });
}

// ---------------------------------------------------------------- the heroes
function stepPlayer(s, p, inp, dt) {
  const pr = p.prev, press = k => inp[k] && !pr[k];
  p.prev = inp;
  p.squish = Math.max(0, p.squish - dt);
  p.inv = Math.max(0, p.inv - dt);
  if (p.st === "bubble") {
    p.bt += dt;
    const q = s.players.find(o => o !== p && (o.st === "play" || o.st === "hidden"));
    const tx = q ? q.x : s.cam.x, tz = q ? q.z - 0.6 : s.cam.z, ty = q ? q.y + 1.8 : 2;
    const k = Math.min(1, dt * 2.5);
    p.x += (tx - p.x) * k; p.z += (tz - p.z) * k; p.y += (ty - p.y) * k + Math.sin(s.t * 2 + p.i) * 0.004;
    if (press("j") && p.bt > 0.5 && q) {
      p.st = "play"; p.vy = 6; p.vx = p.vz = 0; p.inv = 1.6; p.hearts = HEARTS; ev(s, "unpop", { i: p.i, x: p.x, y: p.y, z: p.z });
    }
    return;
  }
  if (p.st === "hidden") {
    const out = -p.hside;
    if (press("j") || inp.mx * out > 0.4) {
      p.st = "play"; p.x = p.hside * (s.W / 2 - 0.45); p.z = p.hz; p.face = out > 0 ? Math.PI / 2 : -Math.PI / 2; p.inv = Math.max(p.inv, 0.3); ev(s, "door");
    }
    return;
  }
  // walking: the stick (or keys) set a target velocity, and the hero eases toward it
  let mx = inp.mx || 0, mz = inp.mz || 0;
  const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
  const acc = (p.ground ? 46 : 30) * dt, tvx = mx * MAXV, tvz = mz * MAXV;
  let dvx = tvx - p.vx, dvz = tvz - p.vz;
  const dl = Math.hypot(dvx, dvz), lim = m > 0.1 ? acc : (p.ground ? 40 : 10) * dt;
  if (dl > lim) { dvx *= lim / dl; dvz *= lim / dl; }
  p.vx += dvx; p.vz += dvz;
  if (m > 0.1) { p.face = Math.atan2(mx, mz); p.idle = 0; } else p.idle += dt;
  if (press("j")) p.jbuf = 0.13; else p.jbuf -= dt;
  p.coy = p.ground ? 0.1 : p.coy - dt;
  if (p.jbuf > 0 && p.coy > 0) { p.vy = JUMP; p.jbuf = 0; p.coy = 0; p.ground = false; ev(s, "jump", { i: p.i }); }
  if (!inp.j && p.vy > JUMP * 0.5) p.vy = JUMP * 0.5;
  p.vy = Math.max(p.vy - GRAV * dt, -FALL_MAX);
  p.pb = p.y;
  const r = moveBody(s, p, dt);
  if (r.head && "qlbu".includes(r.head.k)) bumpBox(s, r.head, p);
  // the shared window: nobody walks more than SPAN ahead of (or behind) their friend. The edge stops you on the
  // ground, and a jump from at or past it goes straight up, but a jump that took off inside the window always
  // finishes (so nobody gets dropped into a pit by the camera).
  if (p.ground) p.air0 = p.z;
  const mates = s.players.filter(q => q !== p && q.st !== "bubble");
  if (mates.length) {
    const hi = Math.min(...mates.map(q => q.z)) + SPAN, lo = Math.max(...mates.map(q => q.z)) - SPAN;
    if (p.z > hi && p.vz > 0 && (p.ground || p.air0 >= hi - 0.01)) p.vz = 0;
    if (p.z < lo && p.vz < 0 && (p.ground || p.air0 <= lo + 0.01)) p.vz = 0;
    if (p.z > hi + SLACK) { p.z = hi + SLACK; p.vz = Math.min(0, p.vz); }
    if (p.z < lo - SLACK) { p.z = lo - SLACK; p.vz = Math.max(0, p.vz); }
  }
  p.walk += Math.hypot(p.vx, p.vz) * dt;
  if (p.ground && p.gb && p.gb.k !== "spike") {
    // a safe spot to come back to after a fall: well inside what we're standing on
    const o = p.gb;
    if (p.x > o.x0 + 0.4 && p.x < o.x1 - 0.4 && p.z > o.z0 + 0.4 && p.z < o.z1 - 0.4) p.safe = { x: p.x, z: p.z };
  }
  // throw a glowball
  if (press("t") && p.lantern && s.balls.filter(b => b.o === p).length < 2) {
    const dx = Math.sin(p.face), dz = Math.cos(p.face);
    s.balls.push({ o: p, x: p.x + dx * 0.5, y: p.y + 0.55, z: p.z + dz * 0.5, r: 0.18, h: 0.36, vx: dx * 9 + p.vx * 0.3, vy: 2, vz: dz * 9 + p.vz * 0.3, life: 1.6 });
    ev(s, "throw");
  }
  // walk into a closet to hide
  const H = s.W / 2;
  if (Math.abs(p.x) > H + 0.12) {
    const c = s.closets.find(c => Math.sign(p.x) === c.side && Math.abs(p.z - c.z) < 0.8);
    if (c) { p.st = "hidden"; p.vx = p.vz = 0; p.hside = c.side; p.hz = c.z; p.hx = c.side * (H + 0.55); p.x = p.hx; p.z = c.z; s.stats.hidden++; ev(s, "door"); return; }
  }
  // spikes
  for (const o of s.boxes) if (o.k === "spike" && p.y < o.y1 + 0.02 && xzHit(p, o, p.x, p.z, p.r - 0.08)) hurt(s, p, "spike");
  // checkpoints light up as anyone passes them, and top up hearts
  for (const c of s.cps) if (!c.lit && p.z > c.z) {
    c.lit = true; s.cp = { x: 0, z: c.z }; ev(s, "cp", { x: c.x, z: c.z });
    for (const q of s.players) if (q.st === "play" || q.st === "hidden") q.hearts = HEARTS;
  }
  // the exit
  if (s.doorOpen && !s.finished && Math.abs(p.x) < 1.0 && p.z > s.L - 0.75) finish(s);
  if (p.y < -5) hurt(s, p, "fall");
}

function finish(s) { s.finished = true; ev(s, "fanfare"); }

// ---------------------------------------------------------------- the baddies
function stepEnts(s, dt) {
  for (const e of s.ents) {
    if (!e.alive) { if (e.dead > 0) { e.dead -= dt; if (e.flip) { e.vy -= GRAV * dt; e.y += e.vy * dt; } } continue; }
    if (!e.awake) { if (Math.abs(e.z - s.cam.z) < 22) e.awake = true; else continue; }
    e.ph += dt;
    if (e.t === "gourd" || e.t === "dust") {
      let dx = 0, dz = 0;
      if (e.t === "dust") {
        const p = nearest(s, e.x, e.z);
        if (p && Math.hypot(p.x - e.x, p.z - e.z) < 8) { const d = Math.hypot(p.x - e.x, p.z - e.z) || 1; dx = (p.x - e.x) / d; dz = (p.z - e.z) / d; }
        else if (e.axis === "x") dx = e.dir; else dz = e.dir;
      } else if (e.axis === "x") dx = e.dir; else dz = e.dir;
      e.vx = dx * e.sp; e.vz = dz * e.sp;
      if (dx || dz) e.face = Math.atan2(dx, dz);
      // turn round at an edge (gourds don't walk into pits) and at the end of the patrol
      if (e.ground) {
        const ax = e.x + dx * (e.r + 0.2), az = e.z + dz * (e.r + 0.2);
        if (groundBelow(s, ax, az, e.y + 0.05) < e.y - 0.3) { e.dir *= -1; e.vx = e.vz = 0; }
      }
      if (e.t === "gourd") {
        if (e.axis === "x" && Math.abs(e.x + e.vx * dt - e.hx) > e.range) e.dir = -Math.sign(e.x - e.hx) || -e.dir;
        if (e.axis === "z" && Math.abs(e.z + e.vz * dt - e.hz) > e.range) e.dir = -Math.sign(e.z - e.hz) || -e.dir;
      }
      e.vy = Math.max(e.vy - GRAV * dt, -FALL_MAX);
      const r = moveBody(s, e, dt);
      if (r.wall && e.t === "gourd") e.dir *= -1;
      if (e.y < -5) { e.alive = false; e.dead = 0; }
    } else if (e.t === "bat") {
      e.tt += dt;
      const nx = e.bx + Math.sin(e.tt * 1.2) * e.range;
      e.face = nx > e.x ? Math.PI / 2 : -Math.PI / 2;
      e.x = nx; e.y = e.by + Math.sin(e.tt * 3.1) * 0.22;
    } else if (e.t === "spider") {
      const near = s.players.some(p => p.st === "play" && Math.hypot(p.x - e.x, p.z - e.z) < 1.9);
      const floor = Math.max(0, groundBelow(s, e.x, e.z, e.y0));
      const tgt = near ? floor + 0.05 : e.y0;
      e.y += clamp(tgt - e.y, -3.6 * dt, 1.8 * dt);
    }
  }
  s.ents = s.ents.filter(e => e.alive || e.dead > 0);
}
function nearest(s, x, z) {
  let best = null, bd = 1e9;
  for (const p of s.players) if (p.st === "play") { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } }
  return best;
}

function collide(s, dt) {
  for (const p of s.players) {
    if (p.st !== "play") continue;
    for (const e of s.ents) {
      if (!e.alive || !e.awake) continue;
      const d = Math.hypot(p.x - e.x, p.z - e.z), top = e.y + e.h;
      if (d < p.r + e.r + 0.25 && p.vy < 0 && p.pb >= top - 0.4 && p.y <= top + 0.08) {
        killEnt(s, e, p, false); e.squash = true;
        p.vy = p.prev.j ? JUMP * 0.95 : JUMP * 0.62; p.y = Math.max(p.y, top); ev(s, "stomp", { x: e.x, y: top, z: e.z });
      } else if (d < p.r + e.r - 0.1 && p.y < top - 0.1 && p.y + p.h > e.y + 0.08) hurt(s, p, "ent");
    }
    // friends bounce on each other's heads
    for (const q of s.players) {
      if (q === p || q.st !== "play") continue;
      const d = Math.hypot(p.x - q.x, p.z - q.z), top = q.y + q.h;
      if (d < p.r + q.r + 0.1 && p.vy < 0 && p.pb >= top - 0.3 && p.y <= top + 0.05) { p.vy = p.prev.j ? JUMP * 1.05 : JUMP * 0.78; p.y = top; q.squish = 0.25; ev(s, "boing"); }
    }
  }
  // glowballs bounce along and bonk baddies
  for (const b of s.balls) {
    b.vy -= 25 * dt;
    const r = moveBody(s, b, dt);
    if (b.ground) b.vy = 4.5;
    b.life -= dt;
    if (r.wall || b.y < -4) b.life = 0;
    for (const e of s.ents) if (e.alive && e.awake && Math.hypot(b.x - e.x, b.z - e.z) < e.r + 0.3 && b.y < e.y + e.h + 0.2 && b.y + b.h > e.y - 0.2) { killEnt(s, e, b.o, true); b.life = 0; ev(s, "stomp", { x: e.x, y: e.y, z: e.z }); }
    const B = s.boss;
    if (B && B.st !== "dead" && B.st !== "intro" && B.inv <= 0 && Math.hypot(b.x - B.x, b.z - B.z) < B.r + 0.25 && b.y < B.y + B.h && b.y + b.h > B.y) { b.life = 0; hitBoss(s, 1, b.o); }
    if (b.life <= 0) ev(s, "fizz", { x: b.x, y: b.y, z: b.z });
  }
  s.balls = s.balls.filter(b => b.life > 0);
  // things to pick up
  for (const it of s.items) {
    if (it.got) continue;
    if (it.t === "lantern") {
      if (it.emerge > 0) { it.emerge -= dt; it.y += dt * 2.2; if (it.emerge <= 0) { it.vz = -3; it.vy = 3; } continue; }
      it.vy -= GRAV * 0.6 * dt;
      const g = groundBelow(s, it.x, it.z + it.vz * dt, it.y + 0.01, 0.15);
      it.z += it.vz * dt; it.y += it.vy * dt;
      if (it.y <= g) { it.y = g; it.vy = 0; it.vz = 0; }
      if (it.y < -5) it.got = true;
    }
    if (it.t === "candy" && it.fall) { it.vy = (it.vy || 0) - 18 * dt; it.y += it.vy * dt; if (it.y < 0.45) { it.y = 0.45; it.fall = false; } }
    for (const p of s.players) {
      if (p.st !== "play") continue;
      if (Math.hypot(p.x - it.x, p.z - it.z) < p.r + 0.32 && it.y > p.y - 0.4 && it.y < p.y + p.h + 0.35) {
        it.got = true;
        if (it.t === "candy") { p.candy++; ev(s, "candy", { x: it.x, y: it.y, z: it.z }); }
        else if (it.t === "lantern") { p.lantern = true; ev(s, "power", { x: it.x, y: it.y, z: it.z, got: true }); }
        break;
      }
    }
  }
  s.items = s.items.filter(it => !it.got);
}

// ---------------------------------------------------------------- the fog face (Hallways)
function stepZoomer(s, dt) {
  const z = s.zoom, act = s.players.filter(p => p.st !== "bubble"), lead = act.length ? Math.max(...act.map(p => p.z)) : 0;
  if (z.st === "idle") {
    if (lead > 8 && lead < s.L - 8) z.t -= dt;
    if (z.t <= 0) { z.st = "warn"; z.t = 3.4; ev(s, "rumble"); }
  } else if (z.st === "warn") {
    z.t -= dt; s.shake = Math.max(s.shake, 0.06);
    if (z.t <= 0) { z.st = "go"; z.z = Math.min(s.L + 4, s.cam.z + 26); ev(s, "whoosh"); }
  } else if (z.st === "go") {
    z.z -= 28 * dt; s.shake = Math.max(s.shake, 0.18);
    for (const p of s.players) if (p.st === "play" && Math.abs(p.z - z.z) < 2.2) hurt(s, p, "zoom");
    if (z.z < s.cam.z - 18) { z.st = "idle"; z.t = 13 + s.rand() * 6; }
  }
}

// ---------------------------------------------------------------- the Landlord (Attic)
export function hitBoss(s, dmg, p) {
  const B = s.boss;
  B.hp -= dmg; B.inv = dmg > 1 ? 1.3 : 0.45; ev(s, "bossHit", { x: B.x, y: B.y + B.h, z: B.z });
  if (p) p.stomps++;
  if (B.hp <= 0) {
    B.st = "dead"; B.t = 0; ev(s, "fanfare"); ev(s, "bossDead");
    for (let i = 0; i < 16; i++) s.items.push({ t: "candy", x: -6 + s.rand() * 12, y: 6 + s.rand() * 4, z: 2 + s.rand() * 10, r: 0.3, ph: s.rand() * 6, fall: true, vy: 0 });
    s.doorOpen = true;
    s.ents.forEach(e => { if (e.alive) killEnt(s, e, null, true); });
  } else if (B.st === "sweep" || B.st === "dive") { B.st = "rise"; B.t = 0; }
}
const FLOAT = 3.9;
function stepBoss(s, dt) {
  const B = s.boss; if (!B) return;
  B.t += dt; B.inv = Math.max(0, B.inv - dt);
  const H = s.W / 2 - B.r - 0.2, zlo = B.r + 0.4, zhi = s.L - B.r - 0.4;
  if (B.st === "intro") {
    B.y += (FLOAT - B.y) * Math.min(1, dt * 1.5);
    if (B.t > 2.6) { B.st = "float"; B.t = 0; ev(s, "boss"); }
  } else if (B.st === "float") {
    const tx = Math.sin(B.t * 0.8) * 5, tz = 9.5 + Math.sin(B.t * 0.5) * 1.5;
    B.x += (tx - B.x) * Math.min(1, dt * 3); B.z += (tz - B.z) * Math.min(1, dt * 3); B.y = FLOAT + Math.sin(B.t * 2) * 0.2;
    const p = nearest(s, B.x, B.z); if (p) B.face = Math.atan2(p.x - B.x, p.z - B.z);
    B.spawnIn -= dt; B.swoopIn -= dt;
    if (B.spawnIn <= 0) {
      B.spawnIn = B.hp <= 3 ? 2.6 : 3.6;
      if (s.ents.filter(e => e.alive).length < 3) { const d = addEnt(s, { t: "dust", x: B.x, z: B.z, y: B.y, axis: "x", dir: s.rand() < 0.5 ? -1 : 1 }); d.awake = true; d.vy = 2; ev(s, "spawn"); }
    }
    if (B.swoopIn <= 0) { B.st = "wind"; B.t = 0; ev(s, "boss"); }
  } else if (B.st === "wind") {
    const p = nearest(s, B.x, B.z);
    if (p) { B.tx = p.x; B.tz = p.z; B.face = Math.atan2(p.x - B.x, p.z - B.z); }
    if (B.t > 0.9) { B.st = "dive"; B.t = 0; const d = Math.hypot(B.tx - B.x, B.tz - B.z) || 1; B.dx = (B.tx - B.x) / d; B.dz = (B.tz - B.z) / d; }
  } else if (B.st === "dive") {
    B.y += (0.02 - B.y) * Math.min(1, dt * 5);
    if (B.t > 0.7) { B.st = "sweep"; B.t = 0; B.y = 0.02; }
  } else if (B.st === "sweep") {
    const sp = B.hp <= 3 ? 7.6 : 6.4;
    B.face = Math.atan2(B.dx, B.dz);
    B.x += B.dx * sp * dt; B.z += B.dz * sp * dt; B.sp = sp;
    if (B.x < -H || B.x > H || B.z < zlo || B.z > zhi || B.t > 3) { B.x = clamp(B.x, -H, H); B.z = clamp(B.z, zlo, zhi); B.st = "rise"; B.t = 0; }
  } else if (B.st === "rise") {
    B.y += (FLOAT - B.y) * Math.min(1, dt * 2.5);
    if (B.t > 1.1) { B.st = "float"; B.t = Math.asin(clamp(B.x / 5, -1, 1)) / 0.8; B.swoopIn = 4 + s.rand() * 2.5; }
  } else if (B.st === "dead") {
    B.y += 2.6 * dt; return;
  }
  if (B.st !== "sweep") B.sp = 0;
  if (B.st === "intro") return;
  const top = B.y + B.h;
  for (const p of s.players) {
    if (p.st !== "play") continue;
    const d = Math.hypot(p.x - B.x, p.z - B.z);
    if (d < p.r + B.r + 0.2 && p.vy < 0 && p.pb >= top - 0.45 && p.y <= top + 0.08) {
      p.vy = JUMP * 0.95; p.y = top;
      if (B.inv <= 0) hitBoss(s, 2, p); else ev(s, "boing");
    } else if (d < p.r + B.r - 0.15 && p.y < top - 0.15 && p.y + p.h > B.y + 0.1 && B.inv <= 0) hurt(s, p, "boss");
  }
}

// ---------------------------------------------------------------- one tick
/** inputs[i] = { mx, mz (-1..1), j, t } for each player. */
export function step(s, inputs, dt = STEP) {
  s.t += dt; s.banner -= dt; s.shake = Math.max(0, s.shake - dt * 0.6);
  for (const o of s.boxes) if (o.bump) o.bump = Math.max(0, o.bump - dt);
  for (const r of s.refills) { r.t -= dt; if (r.t <= 0 && r.o.k === "u") { r.o.k = "l"; ev(s, "refill", { x: (r.o.x0 + r.o.x1) / 2, y: r.o.y1, z: (r.o.z0 + r.o.z1) / 2 }); } }
  s.refills = s.refills.filter(r => r.t > 0);
  if (s.finished) return;
  s.players.forEach((p, i) => stepPlayer(s, p, inputs[i] || {}, dt));
  stepEnts(s, dt);
  collide(s, dt);
  if (s.def.zoomer) stepZoomer(s, dt);
  if (s.boss) stepBoss(s, dt);
  if (s.n > 1 && s.players.every(p => p.st === "bubble") && s.players.some(p => p.bt > 0.8)) respawnAll(s);
  // the camera target: the middle of everyone still playing, and how spread out they are
  const act = s.players.filter(p => p.st !== "bubble");
  if (act.length) {
    const mx = act.reduce((a, p) => a + p.x, 0) / act.length, mz = act.reduce((a, p) => a + p.z, 0) / act.length;
    let spread = 0; for (const a of act) for (const b of act) spread = Math.max(spread, Math.hypot(a.x - b.x, a.z - b.z));
    const k = Math.min(1, dt * 6);
    s.cam.x += (mx - s.cam.x) * k; s.cam.z += (mz - s.cam.z) * k; s.cam.spread += (spread - s.cam.spread) * k;
  }
}

// ---------------------------------------------------------------- facts the tests and the bot lean on
/** Gaps in the floor along the main lane (x = 0): [start, end] pairs. */
export function pits(s) {
  const out = []; let open = null;
  for (let z = 0; z <= s.L; z += 0.05) {
    const g = groundBelow(s, 0, z, 50);
    if (g < -50 && open === null) open = z;
    if (g > -50 && open !== null) { out.push([open, z]); open = null; }
  }
  return out;
}
