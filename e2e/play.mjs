// Gate 3 (browser): click and key through Chapter 1 at 1920×1080 with two players, then the start at 1366×768.
// Fails on any console error or any button outside the window. Screenshots go to shots/.
import { mkdirSync } from "node:fs";
import { launch, serve } from "./pw.mjs";
const shots = new URL("../shots/", import.meta.url).pathname; mkdirSync(shots, { recursive: true });
const srv = await serve(), browser = await launch();
let bad = 0; const say = (ok, msg) => { if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + msg); };

async function run(w, h, tag, full) {
  const page = await browser.newPage({ viewport: { width: w, height: h } }), errors = [];
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", e => errors.push(String(e)));
  const shot = n => page.screenshot({ path: `${shots}${tag}-${n}.png` });
  const inside = async where => {
    const out = await page.evaluate(() => [...document.querySelectorAll("button, .pcard, #bossbar, #banner, #hint, #msg")].filter(b => b.offsetParent && (() => { const r = b.getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5; })()).map(b => b.id || b.className || b.textContent.trim().slice(0, 20)));
    say(!out.length, `${tag} ${where}: everything is inside the window ${out.join(", ")}`);
  };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const P = i => ev(i => { const p = window.__sh3.S.players[i]; return { x: p.x, y: p.y, z: p.z, vy: p.vy, st: p.st, hearts: p.hearts, lantern: p.lantern, candy: p.candy }; }, i);
  const hold = async (key, ms) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); };
  // hold a key until something is true in the game (SwiftShader frames are slow, so wall-clock waits are too)
  const holdUntil = async (key, fn, arg) => { await page.keyboard.down(key); const ok = await page.waitForFunction(fn, arg, { timeout: 6000 }).then(() => true, () => false); await page.keyboard.up(key); return ok; };
  const jumped = i => page.waitForFunction(i => { const p = window.__sh3.S.players[i]; return p.y > 0.05 || p.vy > 0; }, i, { timeout: 3000 }).then(() => true, () => false);
  const waitMode = m => page.waitForFunction(m => window.__sh3 && window.__sh3.mode === m, m, { timeout: 20000 });
  // walk both heroes out of the room's exit door with the keyboard
  const walkOut = async () => {
    await ev(() => { const s = window.__sh3.S; window.__sh3.god = true; for (let i = 0; i < s.players.length; i++) { const p = s.players[i]; p.x = i ? 0.6 : -0.6; p.z = s.L - 2.5; p.y = Math.max(0, window.__sh3.C.groundBelow(s, p.x, p.z, 1)); p.vx = p.vy = p.vz = 0; p.st = "play"; } s.cam.z = s.L - 2.5; });
    await page.keyboard.down("w"); await page.keyboard.down("ArrowUp");
    await page.waitForSelector("#done:not([hidden])", { timeout: 20000 }).catch(() => { });
    await page.keyboard.up("w"); await page.keyboard.up("ArrowUp");
    return page.isVisible("#done");
  };

  await page.goto(srv.url + "?test"); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForFunction(() => window.__sh3 && window.__sh3.mode === "title");
  await page.waitForTimeout(1200); await shot("01-title"); await inside("title");
  say(await ev(() => window.__sh3.drawn) > 1000, `${tag} the 3D title scene draws (${await ev(() => window.__sh3.drawn)} triangles)`);
  await page.click(full ? "#two" : "#one"); await page.waitForSelector("#pick:not([hidden])");
  const thumbsOk = await ev(() => [...document.querySelectorAll(".hero img")].every(i => i.src.startsWith("data:image/png") && i.naturalWidth > 0));
  say(thumbsOk && await page.locator(".hero").count() === (full ? 14 : 7), `${tag} every hero in the picker has a 3D portrait`);
  if (full) {
    await page.click('.hero[data-p="0"][data-h="mitts"]'); await page.click('.hero[data-p="1"][data-h="gizmo"]');
    say(await page.locator('.hero[data-p="1"][data-h="mitts"]').isDisabled(), `${tag} player 2 can't pick the hero player 1 has`);
  }
  await page.waitForTimeout(200); await shot("02-pick"); await inside("hero picker");
  await page.click("#pickGo"); await page.waitForSelector("#doorsScr:not([hidden])");
  say(await page.locator(".door:not([disabled])").count() === 1, `${tag} only door 1 is open on a fresh save`);
  await shot("03-doors"); await inside("doors");
  await page.click('.door[data-door="1"]'); await waitMode("play"); await page.waitForTimeout(900);
  await shot("04-yard"); await inside("yard");
  say(await ev(() => window.__sh3.S.players.map(p => p.hero.id).join()) === (full ? "mitts,gizmo" : "sprout"), `${tag} the picked heroes are the ones playing`);
  // keyboard: walking and quick-tap jumps for each player's side of the keyboard
  const a0 = await P(0); await hold("w", 700); const a1 = await P(0);
  say(a1.z > a0.z + 0.5, `${tag} W walks player 1 forward (${a0.z.toFixed(2)} -> ${a1.z.toFixed(2)})`);
  await hold("d", 300); const a2 = await P(0); say(a2.x > a1.x + 0.2, `${tag} D walks player 1 sideways`);
  await page.waitForTimeout(300); await page.keyboard.press("Space");
  say(await jumped(0), `${tag} a quick tap of Space jumps`);
  await page.waitForTimeout(900);
  if (full) {
    const b0 = await P(1); await hold("ArrowUp", 700); const b1 = await P(1);
    say(b1.z > b0.z + 0.5, `${tag} the up arrow walks player 2 forward`);
    await page.waitForTimeout(300); await page.keyboard.press("Enter");
    say(await jumped(1), `${tag} a quick tap of Enter jumps player 2`);
  }
  // a gourd stomp, seen up close
  await ev(() => { const S = window.__sh3.S, g = S.ents.find(e => e.t === "gourd"); g.sp = 0; const p = S.players[0]; p.x = g.x; p.z = g.z; p.y = g.y + 2.4; p.vy = 0; p.inv = 0; S.cam.z = g.z - 2; S.cam.x = g.x; });
  await page.waitForTimeout(250); await shot("05-yard-stomp");
  await page.waitForFunction(() => window.__sh3.S.players[0].stomps > 0, null, { timeout: 8000 }).catch(() => { });
  say(await ev(() => window.__sh3.S.players[0].stomps) > 0, `${tag} dropping onto a gourd stomps it`);
  await page.waitForTimeout(300);
  say(await walkOut(), `${tag} walking into the house's front door clears the Front Yard`);
  await shot("06-yard-done"); await inside("door cleared");
  say(/Door 1 cleared/.test(await page.textContent("#doneTitle")), `${tag} the clear screen names the door`);
  if (!full) { await page.close(); say(!errors.length, `${tag} no console errors ${errors.slice(0, 3).join(" | ")}`); return; }

  // the Hallways: hide when the lights flicker
  await page.click("#nextDoor"); await waitMode("play"); await page.waitForTimeout(800);
  await shot("07-hall"); await inside("hallways");
  const c = await ev(() => { const S = window.__sh3.S, c = S.closets.find(c => c.z > 15 && c.side < 0), d = S.closets.find(c => c.z > 15 && c.side > 0); for (const [i, k] of [[0, c], [1, d]]) { const p = S.players[i]; p.x = k.side * 1.9; p.z = k.z; p.y = 0; p.vx = p.vz = 0; p.inv = 0; } S.cam.z = c.z; S.zoom.st = "warn"; S.zoom.t = 3.4; return { a: c.side, b: d.side }; });
  await page.waitForTimeout(250); await shot("08-hall-hide-warning");
  say(await page.isVisible("#hide"), `${tag} the lights flicker and HIDE! shows`);
  const hid0 = await holdUntil("a", () => window.__sh3.S.players[0].st === "hidden");
  const hid1 = await holdUntil("ArrowRight", () => window.__sh3.S.players[1].st === "hidden");
  say(hid0 && hid1, `${tag} both players walk into closets and hide`);
  await page.waitForFunction(() => window.__sh3.S.zoom.st === "go" && window.__sh3.S.zoom.z < window.__sh3.S.cam.z + 9, null, { timeout: 15000 });
  await shot("09-hall-fog-face");
  await page.waitForFunction(() => window.__sh3.S.zoom.st === "idle", null, { timeout: 15000 });
  const h0 = await P(0), h1 = await P(1);
  say(h0.hearts === 3 && h1.hearts === 3, `${tag} the fog face rushes past without touching anyone hiding`);
  say(await holdUntil("d", () => window.__sh3.S.players[0].st === "play"), `${tag} walking back out of the closet`);
  await ev(() => { const S = window.__sh3.S; window.__sh3.teleport(1, 0.5, 34); window.__sh3.teleport(0, -0.5, 34.5); });
  await page.waitForTimeout(400); await shot("10-hall-tinker");
  say(await walkOut(), `${tag} the Hallways can be walked out of`);

  // the Basement: dark, light comes from lanterns
  await page.click("#nextDoor"); await waitMode("play"); await page.waitForTimeout(800);
  await shot("11-basement"); await inside("basement");
  await ev(() => { window.__sh3.teleport(0, 0, 6); window.__sh3.teleport(1, 1.2, 4); });
  await page.waitForTimeout(200); await page.keyboard.down("Space"); await page.waitForTimeout(400); await page.keyboard.up("Space");
  await page.waitForFunction(() => window.__sh3.S.items.some(it => it.t === "lantern" && it.emerge <= 0 && it.vz === 0), null, { timeout: 10000 }).catch(() => { });
  await ev(() => { const l = window.__sh3.S.items.find(it => it.t === "lantern"); if (l) window.__sh3.teleport(0, l.x, l.z); });
  await page.waitForTimeout(400);
  say((await P(0)).lantern, `${tag} bonking the purple box from below gives player 1 a lantern`);
  await page.keyboard.press("f"); await page.waitForTimeout(150);
  say(await ev(() => window.__sh3.S.balls.length) > 0, `${tag} F throws a glowball`);
  await page.waitForTimeout(150); await shot("12-basement-lantern");
  say(await walkOut(), `${tag} the Basement can be walked out of`);

  // the Attic: the Landlord
  await page.click("#nextDoor"); await waitMode("play"); await page.waitForTimeout(1500);
  await shot("13-attic-intro"); await inside("attic");
  await page.waitForFunction(() => window.__sh3.S.boss.st === "float", null, { timeout: 15000 });
  await page.waitForTimeout(600); await shot("14-attic-boss");
  await ev(() => { window.__sh3.god = true; });
  let stomps = 0;
  for (let k = 0; k < 4 && stomps < 3; k++) {
    await page.waitForFunction(() => window.__sh3.S.boss.st === "sweep", null, { timeout: 20000 });
    if (k === 0) await shot("15-attic-swoop");
    const hp = await ev(() => { const S = window.__sh3.S, B = S.boss, p = S.players[0]; p.x = B.x; p.z = B.z; p.y = B.y + B.h + 0.6; p.vy = -1; p.st = "play"; return B.hp; });
    await page.waitForFunction(hp => window.__sh3.S.boss.hp < hp, hp, { timeout: 5000 }).catch(() => { });
    if (await ev(() => window.__sh3.S.boss.hp) < hp) stomps++;
    await page.waitForFunction(() => window.__sh3.S.boss.st !== "sweep", null, { timeout: 5000 });
  }
  await page.waitForFunction(() => window.__sh3.S.boss.st === "dead", null, { timeout: 5000 }).catch(() => { });
  say(stomps === 3 && await ev(() => window.__sh3.S.boss.st === "dead" && window.__sh3.S.doorOpen), `${tag} three stomps on his hat beat the Landlord and open the door`);
  await page.waitForTimeout(1200); await shot("16-attic-beaten");
  say(await walkOut(), `${tag} walking out of the Attic`);
  await page.waitForTimeout(500); await shot("17-win");
  say(/beat the Landlord/.test(await page.textContent("#doneTitle")) && await page.isVisible("#doneTitleBtn") && !(await page.isVisible("#nextDoor")), `${tag} the win screen`);
  await inside("win screen");
  // the save remembers every door
  await page.click("#doneDoors"); await page.waitForSelector("#doorsScr:not([hidden])");
  say(await page.locator(".door:not([disabled])").count() === 4 && await page.locator(".door .star").count() === 4, `${tag} all four doors are open and starred after the chapter`);
  await shot("18-doors-all");
  // pause, restart
  await page.click('.door[data-door="2"]'); await waitMode("play"); await page.waitForTimeout(500);
  await page.keyboard.press("Escape"); await page.waitForSelector("#pause:not([hidden])");
  await shot("19-pause"); await inside("pause");
  await page.click("#resume"); await waitMode("play");
  say(await page.isHidden("#pause"), `${tag} pause and keep playing`);
  // a friend who runs out of hearts floats in a bubble until they pop out
  await ev(() => { const S = window.__sh3.S, p = S.players[1]; p.hearts = 1; p.inv = 0; const g = window.__sh3.C.addEnt(S, { t: "gourd", x: p.x, z: p.z, axis: "x", range: 0.01 }); g.awake = true; g.sp = 0; });
  await page.waitForFunction(() => window.__sh3.S.players[1].st === "bubble", null, { timeout: 5000 }).catch(() => { });
  say((await P(1)).st === "bubble", `${tag} out of hearts with a friend still playing: a bubble`);
  await page.waitForTimeout(900); await shot("20-bubble");
  await page.keyboard.press("Enter"); await page.waitForTimeout(150);
  say((await P(1)).st === "play" && (await P(1)).hearts === 3, `${tag} Enter pops player 2 back out with full hearts`);
  await page.close();
  say(!errors.length, `${tag} no console errors ${errors.slice(0, 3).join(" | ")}`);
}

await run(1920, 1080, "1080", true);
await run(1366, 768, "768", false);
await browser.close(); srv.close();
console.log(bad ? `${bad} failed` : "all browser checks passed");
process.exit(bad ? 1 : 0);
