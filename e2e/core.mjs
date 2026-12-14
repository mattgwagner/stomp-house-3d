// Gate 1 (no browser): the rules in core.js, checked directly.
import * as C from "../public/core.js";

let bad = 0; const say = (ok, msg) => { if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + msg); };
const still = { mx: 0, mz: 0, j: false, t: false };
const run = (s, inputs, sec) => { for (let t = 0; t < sec; t += C.STEP) C.step(s, inputs, C.STEP); };
const at = (s, p, x, z, y) => { p.x = x; p.z = z; p.y = y ?? Math.max(0, C.groundBelow(s, x, z, 0.8)); p.vx = p.vy = p.vz = 0; p.inv = 0; p.st = "play"; };
const clearEnts = s => { s.ents.length = 0; };

// 1. Jumps, gaps and the rooms are built so a hero can do everything they ask.
const jh = C.jumpHeight(), reach = C.MAXV * C.airTime();
say(jh > 2.3 && jh < 2.9, `a jump is ${jh.toFixed(2)} tall and carries ${reach.toFixed(2)} at a run`);
for (let i = 0; i < C.ROOMS.length; i++) {
  const s = C.makeGame({ room: i }), R = C.ROOMS[i];
  for (const [a, b] of C.pits(s)) say(b - a <= reach - 1.2, `${R.name}: the pit at ${a.toFixed(1)} is ${(b - a).toFixed(2)} wide, jumpable with room to spare`);
  for (const o of s.boxes.filter(o => "qlb".includes(o.k))) {
    const under = C.groundBelow(s, (o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2, o.y0 - 0.01);
    const gap = o.y0 - under;
    say(gap > C.PH + 0.1 && gap < C.PH + jh - 0.15, `${R.name}: the ${o.k} box at z ${((o.z0 + o.z1) / 2).toFixed(1)} sits ${gap.toFixed(2)} up: walk under it, bonk it with a jump`);
  }
  for (const o of s.boxes.filter(o => ["crate", "hedge", "porch", "trunk", "barrel", "pipe"].includes(o.k) && !o.booth)) say(o.y1 < jh - 0.3, `${R.name}: the ${o.k} at z ${o.z0.toFixed(1)} (${o.y1} tall) can be jumped onto`);
  for (const it of s.items.filter(it => it.t === "candy")) {
    const g = C.groundBelow(s, it.x, it.z, it.y);
    say(it.y - g < C.PH + jh - 0.2 || g < -50 && it.y < jh + C.PH, `${R.name}: candy at ${it.x.toFixed(1)},${it.y.toFixed(1)},${it.z.toFixed(1)} is in reach`);
  }
  if (!R.boss) {
    const exitG = C.groundBelow(s, 0, s.L - 0.4, 50);
    say(exitG > -50, `${R.name}: there's floor in front of the exit door`);
  }
}
const hall = C.makeGame({ room: 1 });
let worst = 0; for (let z = 3; z < hall.L - 3; z += 0.5) worst = Math.max(worst, Math.min(...hall.closets.map(c => Math.abs(c.z - z))));
say(worst < 3.5, `Hallways: there's always a closet within ${worst.toFixed(1)} along the hall (the warning gives 3.4 s, about ${(3.4 * C.MAXV).toFixed(0)} tiles of running)`);

// 2. Walking, jumping, and a quick tap still jumps (the 2D game's lesson: latch taps, and a one-tick press must count).
{
  const s = C.makeGame({ room: 0 }), p = s.players[0]; clearEnts(s);
  run(s, [{ mx: 0, mz: 1 }], 1);
  say(p.z > 5 && Math.abs(p.vz - C.MAXV) < 0.01, `walking forward reaches full speed (${p.vz.toFixed(2)}) and goes ${p.z.toFixed(1)}`);
  run(s, [still], 0.5);
  C.step(s, [{ j: true }]); run(s, [still], 0.05);
  say(p.vy > 0 && p.y > 0, `a jump pressed for a single tick still jumps (vy ${p.vy.toFixed(1)})`);
  run(s, [still], 1);
  C.step(s, [{ j: true }]); for (let i = 0; i < 80; i++) C.step(s, [{ j: true }]);
  let top = 0; for (let i = 0; i < 120; i++) { C.step(s, [{ j: true }]); top = Math.max(top, p.y); }
  run(s, [still], 1);
  C.step(s, [{ j: true }]); let topTap = 0; for (let i = 0; i < 120; i++) { C.step(s, [still]); topTap = Math.max(topTap, p.y); }
  say(topTap < 1.2 && topTap > 0.3, `a tap gives a short hop (${topTap.toFixed(2)}), holding jumps higher`);
}

// 3. Stomping: falling onto a baddie squashes it and bounces you; walking into it costs a heart.
{
  const s = C.makeGame({ room: 0 }), p = s.players[0];
  s.ents.length = 0; const g = C.addEnt(s, { t: "gourd", x: 0, z: 6, axis: "x", range: 0.01 }); g.awake = true; g.sp = 0;
  at(s, p, 0.55, 6, 2.2); p.vy = -1;
  run(s, [still], 0.4);
  say(!g.alive && p.stomps === 1 && p.hearts === 3, `landing a little off-centre on a gourd still stomps it (generous 3D hitbox), no heart lost`);
  const g2 = C.addEnt(s, { t: "gourd", x: 0, z: 9, axis: "x", range: 0.01 }); g2.awake = true; g2.sp = 0;
  at(s, p, 0, 7.5); run(s, [{ mz: 1 }], 0.6);
  say(p.hearts === 2 && g2.alive, `walking into a gourd costs a heart (${p.hearts} left)`);
  p.lantern = true; p.inv = 0; at(s, p, 0, 8.4); run(s, [{ mz: 1 }], 0.3);
  say(p.hearts === 2 && !p.lantern, `the lantern takes a hit for you`);
  const b = C.addEnt(s, { t: "bat", x: 0, z: 12, y: 1.35, range: 0.01 }); b.awake = true;
  at(s, p, 0, 12); run(s, [still], 0.3);
  say(p.hearts === 2 && b.alive, `walking under a bat is safe`);
}

// 4. Hearts, bubbles and checkpoints.
{
  const s = C.makeGame({ room: 0, n: 2 }), [a, b] = s.players; clearEnts(s);
  at(s, a, 0, 6); a.hearts = 1;
  s.ents.push(Object.assign(C.addEnt(s, { t: "gourd", x: 0, z: 6.3, axis: "x", range: 0.01 }), { awake: true, sp: 0 }));
  run(s, [still, still], 0.1);
  say(a.st === "bubble" && b.st === "play", `out of hearts with a friend still going: you float in a bubble`);
  s.ents.length = 0;
  run(s, [still, still], 0.6); C.step(s, [{ j: true }, still]);
  say(a.st === "play" && a.hearts === 3, `pressing jump pops you back out with full hearts`);
  const s1 = C.makeGame({ room: 0 }), p = s1.players[0]; clearEnts(s1);
  at(s1, p, 0, 21.3, 0.5); p.safe = { x: 0, z: 19 };
  run(s1, [still], 2);
  say(p.hearts === 2 && p.st === "play" && Math.abs(p.z - 19) < 0.01, `falling in a pit costs a heart and puts you back where you last stood`);
  p.hearts = 1; at(s1, p, 0, 21.3, 0.5); run(s1, [still], 2);
  say(p.hearts === 3 && Math.abs(p.z - s1.cp.z) < 0.01, `solo, losing the last heart starts you over at the checkpoint with full hearts`);
  at(s1, p, 0, 42); p.hearts = 1; run(s1, [{ mz: 1 }], 0.6);
  say(s1.cps[0].lit && p.hearts === 3 && s1.cp.z === s1.cps[0].z, `passing the lamp post lights it, makes it the checkpoint and tops up hearts`);
}

// 5. Boxes: ? gives candy, L gives a lantern, bricks break only with a lantern; glowballs bonk baddies.
{
  const s = C.makeGame({ room: 0 }), p = s.players[0]; clearEnts(s);
  const q = s.boxes.find(o => o.k === "q"), cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2;
  at(s, p, cx, cz); C.step(s, [{ j: true }]); run(s, [{ j: true }], 0.6);
  say(q.k === "u" && p.candy === 1, `bonking a ? box from below gives candy and uses it up`);
  const br = s.boxes.find(o => o.k === "b");
  at(s, p, (br.x0 + br.x1) / 2, (br.z0 + br.z1) / 2); run(s, [still], 0.2); C.step(s, [{ j: true }]); run(s, [{ j: true }], 0.6);
  say(!br.gone, `a brick doesn't break without a lantern`);
  const l = s.boxes.find(o => o.k === "l");
  at(s, p, (l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2); run(s, [still], 0.2); C.step(s, [{ j: true }]); run(s, [{ j: true }], 0.3);
  const lan = s.items.find(it => it.t === "lantern");
  say(l.k === "u" && lan, `bonking an L box lets a lantern out`);
  run(s, [still], 1.5);
  at(s, p, lan.x, lan.z); run(s, [still], 0.1);
  say(p.lantern, `picking up the lantern`);
  at(s, p, (br.x0 + br.x1) / 2, (br.z0 + br.z1) / 2); run(s, [still], 0.2); C.step(s, [{ j: true }]); run(s, [{ j: true }], 0.6);
  say(br.gone, `with the lantern, bonking a brick breaks it`);
  const g = C.addEnt(s, { t: "gourd", x: 0, z: p.z + 4, axis: "x", range: 0.01 }); g.awake = true; g.sp = 0;
  at(s, p, 0, p.z); p.face = 0; run(s, [still], 0.2); C.step(s, [{ t: true }]); run(s, [still], 1);
  say(!g.alive && p.stomps >= 1, `a thrown glowball bonks a gourd`);
}

// 6. The Hallways: the fog face hurts anyone out in the hall, and nobody in a closet.
{
  const s = C.makeGame({ room: 1, n: 2 }), [a, b] = s.players; clearEnts(s);
  const c = s.closets.find(c => c.z > 15);
  at(s, a, c.side * 2, c.z); at(s, b, 0, c.z + 1);
  run(s, [{ mx: c.side }, still], 0.8);
  say(a.st === "hidden", `walking sideways into a closet hides you`);
  s.zoom.st = "warn"; s.zoom.t = 0.01; s.cam.z = c.z;
  let t = 0; while (s.zoom.st !== "idle" && t < 5) { C.step(s, [still, still]); t += C.STEP; }
  say(a.st === "hidden" && a.hearts === 3 && b.hearts === 2, `the fog face rushes past: the hider is fine, the one in the hall loses a heart`);
  C.step(s, [{ mx: -c.side }, still]);
  say(a.st === "play", `stepping out of the closet`);
}

// 7. The shared window: two heroes can't drift more than SPAN apart (plus the end of a jump).
{
  const s = C.makeGame({ room: 0, n: 2 }), [a, b] = s.players; clearEnts(s);
  run(s, [{ mz: 1 }, still], 5);
  say(a.z - b.z <= C.SPAN + 0.1 && a.z - b.z > C.SPAN - 0.5, `walking away from a friend stops at the window edge (${(a.z - b.z).toFixed(2)} apart)`);
  run(s, [{ mz: -1 }, still], 1);
  say(a.z - b.z < C.SPAN - 2, `walking back is always allowed`);
}

// 8. The Landlord: stomps when he's low (2 each), glowballs (1 each), and the door opens when he's beaten.
{
  const s = C.makeGame({ room: 3 }), p = s.players[0], B = s.boss;
  run(s, [still], 3);
  say(B.st === "float" && B.y > 3.5, `the Landlord floats out of reach after his entrance`);
  at(s, p, B.x, B.z, 0); run(s, [{ j: true }], 0.8);
  say(B.hp === 6, `jumping under him while he floats doesn't reach his hat`);
  let stomps = 0;
  for (let k = 0; k < 6 && B.st !== "dead"; k++) {
    let g = 0; while (B.st !== "sweep" && g++ < 20000) C.step(s, [still]);
    const hp = B.hp; at(s, p, B.x, B.z, B.y + B.h + 0.5); p.vy = -2; run(s, [still], 0.15);
    if (B.hp === hp - 2) stomps++;
    run(s, [still], 1.5);
  }
  say(B.st === "dead" && stomps === 3 && s.doorOpen, `three stomps on a swooping Landlord beat him and open the door (${stomps} stomps)`);
  at(s, p, 0, s.L - 0.5); run(s, [still], 0.1);
  say(s.finished, `walking out the door finishes the Attic`);
  const s2 = C.makeGame({ room: 3 }), q = s2.players[0];
  run(s2, [still], 3); s2.boss.inv = 0;
  s2.balls.push({ o: q, x: s2.boss.x, y: s2.boss.y + 0.5, z: s2.boss.z, r: 0.18, h: 0.36, vx: 0, vy: 0, vz: 0, life: 1 });
  C.step(s2, [still]);
  say(s2.boss.hp === 5, `a glowball takes 1 off him`);
}

// 9. Same seed, same game.
{
  const go = () => { const s = C.makeGame({ room: 3, seed: 9 }); run(s, [{ mx: 0.3, mz: 0.5 }], 12); return JSON.stringify([s.boss.x, s.boss.z, s.boss.st, s.ents.length, s.players[0].x]); };
  say(go() === go(), `the sim is deterministic for a seed`);
}

console.log(bad ? `${bad} failed` : "all core checks passed");
process.exit(bad ? 1 : 0);
