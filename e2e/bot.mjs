// Gate 2 (no browser, deterministic): a sim-stepped runner bot must finish every room of Chapter 1.
// - It follows each room's main lane (core's `route`), jumping at pits, walls and steps it sees just ahead.
// - Baddies, spikes and the Landlord can't hurt it, but pits and the fog face can: it has to clear every pit
//   and, in the Hallways, duck into a closet whenever the lights flicker.
// - The Landlord has to go down to stomps (jumping on him when he swoops low), then the bot walks out the door.
// Runs with one player and with two (the shared camera window must never trap anyone), then once more with
// baddies switched back on, just to print how many hits a careless runner takes.
import * as C from "../public/core.js";

const DT = C.STEP;
let failed = false;
const say = (ok, msg) => { if (!ok) failed = true; console.log((ok ? "ok   " : "FAIL ") + msg); };

function hideTarget(s, p) {
  const H = s.W / 2;
  let best = null, bd = 1e9;
  for (const c of s.closets) {
    // don't pick a closet across a pit
    const z0 = Math.min(p.z, c.z), z1 = Math.max(p.z, c.z);
    if ((s._pits ||= C.pits(s)).some(([a, b]) => a < z1 && b > z0)) continue;
    const d = Math.abs(c.z - p.z) + Math.abs(c.side * H - p.x) * 0.3;
    if (d < bd) { bd = d; best = c; }
  }
  return best || s.closets.reduce((a, c) => Math.abs(c.z - p.z) < Math.abs(a.z - p.z) ? c : a);
}

function makeBot(s, i, { speed = 1, wait = 0 } = {}) {
  const st = { wp: 0, hold: 0, stuck: 0, last: { x: 0, z: 0 }, prevJ: false, t: 0 };
  return () => {
    const p = s.players[i], H = s.W / 2;
    const inp = { mx: 0, mz: 0, j: false, t: false };
    if ((st.t += DT) < wait) return inp;
    if (p.st === "bubble") { inp.j = !st.prevJ; st.prevJ = inp.j; return inp; }
    const z = s.zoom, danger = s.def.zoomer && (z.st === "warn" || (z.st === "go" && z.z > p.z - 3));
    if (p.st === "hidden") { if (!danger) inp.mx = -p.hside; st.prevJ = false; return inp; }
    let tx, tz, push = 0;
    if (danger) {
      const c = hideTarget(s, p);
      tx = c.side * (H - 0.35); tz = c.z;
      if (Math.abs(p.z - c.z) < 0.35 && Math.abs(p.x - tx) < 0.5) push = c.side;
    } else {
      let t = s.route[st.wp];
      while (t && Math.hypot(t[0] - p.x, t[1] - p.z) < 0.5 && st.wp < s.route.length - 1) t = s.route[++st.wp];
      [tx, tz] = t;
    }
    let dx = tx - p.x, dz = tz - p.z; const d = Math.hypot(dx, dz) || 1;
    if (push) { inp.mx = push; } else { const hurry = danger || (s._pits ||= C.pits(s)).some(([a, b]) => p.z > a - 3 && p.z < b + 0.5);
      const k = Math.min(1, d / 0.4) * (hurry ? 1 : speed); inp.mx = dx / d * k; inp.mz = dz / d * k; }
    // jump at a pit, a wall or a step just ahead (or when stuck)
    const hx = inp.mx, hz = inp.mz, hl = Math.hypot(hx, hz);
    let want = false;
    if (p.ground && hl > 0.3) {
      for (const la of [0.45, 0.75]) {
        const ax = p.x + hx / hl * la, az = p.z + hz / hl * la;
        if (C.groundBelow(s, ax, az, p.y + 0.1) < p.y - 1.5) want = true;
        const top = C.groundBelow(s, ax, az, p.y + 2.3, p.r * 0.6);
        if (top > p.y + 0.12) want = true;
      }
      const moved = Math.hypot(p.x - st.last.x, p.z - st.last.z);
      st.stuck = moved < 0.002 ? st.stuck + DT : 0;
      if (st.stuck > 0.3) want = true;
    }
    st.last = { x: p.x, z: p.z };
    if (want && !st.prevJ) st.hold = 0.36;
    st.hold -= DT;
    inp.j = st.hold > 0 && (p.ground ? !st.prevJ : true);
    st.prevJ = inp.j;
    return inp;
  };
}

// the Landlord: when he swoops low, run at where he's going and jump on his hat
function makeBossBot(s, i, home) {
  const st = { prevJ: false, hold: 0 };
  return () => {
    const p = s.players[i], B = s.boss, inp = { mx: 0, mz: 0, j: false, t: false };
    if (p.st === "bubble") { inp.j = !st.prevJ; st.prevJ = inp.j; return inp; }
    let tx = home[0], tz = home[1];
    const low = B.st === "sweep" || (B.st === "dive" && B.t > 0.25);
    if (B.st === "dead") { tx = 0; tz = s.L; }
    else if (low) { const lead = B.st === "sweep" ? 0.42 : 0; tx = B.x + B.dx * B.sp * lead; tz = B.z + B.dz * B.sp * lead; }
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz) || 1, k = Math.min(1, d / 1.0);
    inp.mx = dx / d * k; inp.mz = dz / d * k;
    if (low && p.ground && Math.hypot(B.x - p.x, B.z - p.z) < 2.6 && !st.prevJ) st.hold = 0.4;
    st.hold -= DT;
    inp.j = st.hold > 0 && (p.ground ? !st.prevJ : true);
    st.prevJ = inp.j;
    return inp;
  };
}

function runRoom(ri, n, god, seed = 3, opts = []) {
  const s = C.makeGame({ room: ri, n, picks: [0, 2], seed, god });
  const bots = s.players.map((p, i) => s.boss ? makeBossBot(s, i, [i ? 3 : -3, 3]) : makeBot(s, i, opts[i]));
  let t = 0, maxSpread = 0, hp = s.boss ? s.boss.hp : 0, stomps = 0;
  const limit = s.boss ? 150 : 180;
  while (!s.finished && t < limit) {
    C.step(s, bots.map(b => b()), DT); t += DT;
    s.ev.length = 0;
    if (n > 1) { const [a, b] = s.players; if (a.st !== "bubble" && b.st !== "bubble") maxSpread = Math.max(maxSpread, Math.abs(a.z - b.z)); }
    if (s.boss && s.boss.hp < hp) { stomps++; hp = s.boss.hp; }
  }
  if (process.env.DEBUG) console.log('  end', s.players.map(p => [p.x.toFixed(2), p.y.toFixed(2), p.z.toFixed(2), p.st, p.hearts].join(' ')), s.boss ? s.boss.st + ' hp ' + s.boss.hp : '');
  return { s, t, maxSpread, stomps };
}

const SAFE = ["ent", "spike", "boss"];
for (const n of [1, 2]) {
  for (let ri = 0; ri < C.ROOMS.length; ri++) {
    // in two-player runs, player 2 stands still for 6 s first: player 1 must get held at the edge of the shared window
    const R = C.ROOMS[ri], { s, t, maxSpread, stomps } = runRoom(ri, n, SAFE, 3, [{}, { wait: 6 }]);
    const st = s.stats, tag = `${n}P ${R.name}`;
    if (R.boss) say(s.finished && s.boss.st === "dead", `${tag}: the Landlord went down to ${stomps} stomps and the bot walked out in ${t.toFixed(1)}s (falls ${st.falls})`);
    else say(s.finished && st.falls === 0 && st.hits === 0, `${tag}: finished in ${t.toFixed(1)}s, pit falls ${st.falls}, fog-face hits ${st.hits - st.falls}${R.zoomer ? `, hid ${st.hidden} times` : ""}`);
    if (n > 1) say(maxSpread <= C.SPAN + C.SLACK && (R.boss || maxSpread > C.SPAN - 1), `${tag}: the two players stayed inside the shared window, ${C.SPAN} apart plus a jump's slack (max ${maxSpread.toFixed(2)})`);
  }
}
// a slow walker on a few seeds meets the fog face several times, so one lucky timing can't hide a bad closet layout
for (const seed of [11, 29, 47]) {
  const { s, t } = runRoom(1, 1, SAFE, seed, [{ speed: 0.25 }]);
  say(s.finished && s.stats.hits === 0, `Hallways seed ${seed}: finished in ${t.toFixed(1)}s, hid ${s.stats.hidden} times, hits ${s.stats.hits} (falls ${s.stats.falls})`);
}
// with baddies on: information only (the runner doesn't dodge anything)
for (let ri = 0; ri < C.ROOMS.length - 1; ri++) {
  const { s, t } = runRoom(ri, 1, []);
  console.log(`info 1P ${C.ROOMS[ri].name} with baddies on: ${s.finished ? "finished" : "not finished"} in ${t.toFixed(1)}s, hits ${s.stats.hits}`);
}
process.exit(failed ? 1 : 0);
