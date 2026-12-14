// Stomp House 3D: everything you see and hear. The rooms and models in three.js, the follow camera,
// the HUD and screens, keyboard and gamepads, saves and synth sound. The rules live in core.js.
import * as THREE from "./three.min.js";
import * as C from "./core.js";

const Q = new URLSearchParams(location.search), TEST = Q.has("test");
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);

// ---------------------------------------------------------------- save
const SAVE_KEY = TEST ? "stomphouse3d.test" : "stomphouse3d.v1";
let save = { open: 1, cleared: [] };
try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || "null"); if (s && s.open) save = { open: s.open, cleared: s.cleared || [] }; } catch { }
function store() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { } }

// ---------------------------------------------------------------- sound (synth only, no files)
let AC = null, master = null, muted = false;
function ac() {
  try {
    if (!AC) { AC = new AudioContext(); master = AC.createGain(); master.gain.value = 0.5; master.connect(AC.destination); }
    if (AC.state === "suspended") AC.resume();
  } catch { }
  return AC;
}
function tone(f, d, type = "square", v = 0.12, slide = 0, delay = 0) {
  if (muted || !AC) return;
  const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + d + 0.02);
}
function noise(d, v = 0.15, delay = 0, hi = 1) {
  if (muted || !AC) return;
  const t = AC.currentTime + delay, n = Math.floor(AC.sampleRate * d), buf = AC.createBuffer(1, n, AC.sampleRate), a = buf.getChannelData(0);
  for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = AC.createBufferSource(), g = AC.createGain(), fl = AC.createBiquadFilter();
  fl.type = "lowpass"; fl.frequency.value = 900 * hi; s.buffer = buf; g.gain.value = v;
  s.connect(fl); fl.connect(g); g.connect(master); s.start(t);
}
const SFX = {
  jump: () => tone(300, 0.16, "square", 0.06, 2.2),
  stomp: () => { tone(260, 0.12, "square", 0.1, 0.35); noise(0.08, 0.1); },
  boing: () => tone(180, 0.25, "triangle", 0.15, 3),
  candy: () => { tone(988, 0.06, "square", 0.06); tone(1319, 0.18, "square", 0.06, 1, 0.06); },
  power: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.1, "square", 0.07, 1, i * 0.06)),
  hurt: () => tone(440, 0.3, "sawtooth", 0.08, 0.3),
  pop: () => { tone(600, 0.2, "triangle", 0.15, 0.25); noise(0.1, 0.08, 0, 3); },
  bump: () => tone(140, 0.08, "square", 0.08, 0.7),
  brk: () => noise(0.25, 0.25, 0, 1.5),
  cp: () => [392, 523, 659].forEach((f, i) => tone(f, 0.15, "triangle", 0.12, 1, i * 0.08)),
  door: () => tone(110, 0.25, "sawtooth", 0.05, 1.4),
  throw: () => tone(700, 0.12, "square", 0.05, 0.5),
  rumble: () => { for (let i = 0; i < 6; i++) noise(0.5, 0.18, i * 0.45, 0.25); tone(55, 2.8, "sawtooth", 0.06, 0.8); },
  whoosh: () => { noise(1.2, 0.35, 0, 2); tone(220, 1.1, "sawtooth", 0.07, 0.25); },
  fanfare: () => [523, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i === 6 ? 0.5 : 0.13, "square", 0.08, 1, i * 0.13)),
  boss: () => { tone(90, 0.6, "sawtooth", 0.12, 0.6); noise(0.4, 0.15); },
  bossHit: () => { tone(500, 0.3, "square", 0.1, 0.3); noise(0.2, 0.2); },
  spawn: () => tone(240, 0.2, "triangle", 0.08, 1.8),
};
function sfx(n) { try { SFX[n] && SFX[n](); } catch { } }
// a little looping tune for each room (the same tunes as the 2D game)
const SONGS = {
  yard: { bpm: 132, root: 110, bass: [0, null, 7, null, 0, null, 7, null, 3, null, 10, null, 5, null, 7, null],
    mel: [12, null, 15, null, 19, null, 17, 15, 12, null, null, 10, 12, null, null, null, 15, null, 17, null, 19, null, 22, 19, 17, null, 15, null, 12, null, null, null] },
  hall: { bpm: 100, root: 98, bass: [0, null, null, null, 1, null, null, null, 0, null, null, null, 6, null, 5, null],
    mel: [12, null, null, 13, null, null, 12, null, null, null, 18, null, 17, null, null, null, 12, null, null, 15, null, null, 13, null, 12, null, null, null, null, null, null, null] },
  base: { bpm: 110, root: 87.3, bass: [0, null, 0, null, 3, null, 0, null, 7, null, 6, null, 3, null, null, null],
    mel: [24, null, null, null, null, null, 22, null, null, null, null, null, 19, null, null, null, 24, null, null, null, 27, null, null, null, 26, null, null, null, null, null, null, null] },
  attic: { bpm: 150, root: 110, bass: [0, 0, 12, 0, 0, 12, 0, 10, 0, 0, 12, 0, 3, 5, 7, 10],
    mel: [12, null, 15, 12, 17, null, 15, null, 19, null, 18, null, 17, 15, 12, null, 12, null, 15, 12, 20, null, 19, null, 17, null, 15, null, 14, 15, 12, null] },
};
let song = null, songStep = 0, songNext = 0;
function playSong(name) { song = SONGS[name] || null; songStep = 0; songNext = AC ? AC.currentTime + 0.1 : 0; }
setInterval(() => {
  if (!AC || !song || muted || mode !== "play") { if (AC) songNext = AC.currentTime + 0.05; return; }
  const sp = 60 / song.bpm / 2;
  while (songNext < AC.currentTime + 0.2) {
    const b = song.bass[songStep % song.bass.length], m = song.mel[songStep % song.mel.length], dl = Math.max(0, songNext - AC.currentTime);
    if (b !== null) tone(song.root * 2 ** (b / 12), sp * 0.9, "triangle", 0.07, 1, dl);
    if (m !== null) tone(song.root * 2 * 2 ** (m / 12), sp * 0.8, "square", 0.025, 1, dl);
    songStep++; songNext += sp;
  }
}, 50);

// ---------------------------------------------------------------- input
// HIT latches every key press until the next sim step, so a tap between two steps is never lost.
const KEYS = new Set(), HIT = new Set();
const MAP = [
  { l: ["KeyA"], r: ["KeyD"], u: ["KeyW"], d: ["KeyS"], j: ["Space", "KeyG"], t: ["KeyF", "KeyE"] },
  { l: ["ArrowLeft"], r: ["ArrowRight"], u: ["ArrowUp"], d: ["ArrowDown"], j: ["Enter", "ShiftRight", "Numpad0"], t: ["Slash", "Period", "ControlRight", "NumpadDecimal"] },
];
const SOLO = { l: ["KeyA", "ArrowLeft"], r: ["KeyD", "ArrowRight"], u: ["KeyW", "ArrowUp"], d: ["KeyS", "ArrowDown"],
  j: ["Space", "Enter", "ShiftRight", "KeyG", "Numpad0"], t: ["KeyF", "KeyE", "Slash", "Period", "ShiftLeft"] };
addEventListener("keydown", e => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code) || (mode === "play" && ["Enter", "Slash", "Period", "Quote"].includes(e.code))) e.preventDefault();
  if (e.repeat) return;
  KEYS.add(e.code); HIT.add(e.code); ac();
  if ((e.code === "Escape" || e.code === "KeyP") && (mode === "play" || mode === "pause")) togglePause();
});
addEventListener("keyup", e => KEYS.delete(e.code));
addEventListener("blur", () => { KEYS.clear(); if (mode === "play" && !TEST) togglePause(); });
const FAKE = [{}, {}]; // test hook: forced input per player
function readInput(i) {
  const m = NPLAYERS === 1 ? SOLO : MAP[i], any = ks => ks.some(k => KEYS.has(k) || HIT.has(k));
  let l = any(m.l), r = any(m.r), u = any(m.u), d = any(m.d), j = any(m.j), t = any(m.t), ax = 0, ay = 0;
  try {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    const p = pads[NPLAYERS === 1 ? 0 : i];
    if (p) {
      const b = n => p.buttons[n] && p.buttons[n].pressed;
      ax = Math.abs(p.axes[0] || 0) > 0.2 ? p.axes[0] : 0; ay = Math.abs(p.axes[1] || 0) > 0.2 ? p.axes[1] : 0;
      l ||= b(14); r ||= b(15); u ||= b(12); d ||= b(13); j ||= b(0) || b(1); t ||= b(2) || b(3) || b(5) || b(7);
    }
  } catch { }
  let mx = (r ? 1 : 0) - (l ? 1 : 0) + ax, mz = (u ? 1 : 0) - (d ? 1 : 0) - ay;
  const f = FAKE[i];
  if (f.mx !== undefined) mx = f.mx; if (f.mz !== undefined) mz = f.mz;
  return { mx: clamp(mx, -1, 1), mz: clamp(mz, -1, 1), j: j || !!f.j, t: t || !!f.t };
}

// ---------------------------------------------------------------- three.js setup
const canvas = $("c");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 200);
function fit() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener("resize", fit); fit();
const V = (x, y, z) => new THREE.Vector3(x, y, -z); // core (z forward) to three (z toward the camera)

const matCache = new Map();
function mat(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshLambertMaterial({ color, ...o }));
  return matCache.get(key);
}
const basic = (color, o = {}) => new THREE.MeshBasicMaterial({ color, ...o });
const INK = new THREE.MeshBasicMaterial({ color: 0x1b1030, side: THREE.BackSide });
function mesh(geo, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); return o; }
function outline(o, k = 1.08) { const h = new THREE.Mesh(o.geometry, INK); h.position.copy(o.position); h.rotation.copy(o.rotation); h.scale.copy(o.scale).multiplyScalar(k); return h; }
const G = {
  sph: new THREE.SphereGeometry(1, 14, 10), sphLo: new THREE.SphereGeometry(1, 8, 6), box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 12), cone: new THREE.ConeGeometry(1, 1, 8), cone4: new THREE.ConeGeometry(1, 1, 4),
  torus: new THREE.TorusGeometry(1, 0.12, 6, 16), smile: new THREE.TorusGeometry(1, 0.22, 4, 10, Math.PI),
  body: new THREE.CapsuleGeometry(0.29, 0.28, 4, 12), circle: new THREE.CircleGeometry(1, 20), plane: new THREE.PlaneGeometry(1, 1),
};
function canvasTex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const shadowTex = canvasTex(64, 64, (g, w) => { const r = g.createRadialGradient(32, 32, 4, 32, 32, 31); r.addColorStop(0, "rgba(0,0,0,.85)"); r.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = r; g.fillRect(0, 0, w, w); });
const glowTex = canvasTex(64, 64, (g, w) => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, "rgba(255,230,140,1)"); r.addColorStop(0.4, "rgba(255,210,90,.45)"); r.addColorStop(1, "rgba(255,210,90,0)"); g.fillStyle = r; g.fillRect(0, 0, w, w); });

// ---------------------------------------------------------------- models (ported from the 2D drawings)
function heroModel(h) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const c = mat(h.c), d = mat(h.d), dark = mat(0x2a1a3a), white = mat(0xffffff), ink = mat(0x1b1030);
  const torso = mesh(G.body, c, 0, 0.5, 0, 1.08, 1, 0.92);
  body.add(outline(torso, 1.07), torso);
  body.add(mesh(G.sph, mat(0xffffff, { transparent: true, opacity: 0.32 }), 0, 0.34, 0.24, 0.15, 0.13, 0.06));
  const feet = [-1, 1].map(s => { const f = mesh(G.sph, dark, s * 0.13, 0.06, 0.04, 0.13, 0.08, 0.17); body.add(f); return f; });
  const eyes = new THREE.Group(); eyes.position.set(0, 0.6, 0.22); body.add(eyes);
  for (const s of [-1, 1]) { eyes.add(mesh(G.sph, white, s * 0.11, 0, 0, 0.1, 0.12, 0.07)); eyes.add(mesh(G.sph, ink, s * 0.11, 0, 0.06, 0.045, 0.06, 0.03)); }
  const mouth = mesh(G.smile, ink, 0, 0.45, 0.255, 0.055, 0.055, 0.055); mouth.rotation.z = Math.PI; body.add(mouth);
  const top = 0.94, acc = new THREE.Group(); acc.position.y = top; body.add(acc);
  let spin = null, blink = null;
  if (h.acc === "leaf") {
    acc.add(mesh(G.cyl, d, 0, 0.06, 0, 0.02, 0.14, 0.02));
    const l1 = mesh(G.sph, mat(0x7dff8a), 0.1, 0.14, 0, 0.12, 0.04, 0.06); l1.rotation.z = 0.5; acc.add(l1);
    const l2 = mesh(G.sph, mat(0x7dff8a), -0.07, 0.12, 0, 0.09, 0.03, 0.05); l2.rotation.z = -0.5; acc.add(l2);
  } else if (h.acc === "ears") {
    for (const s of [-1, 1]) { const e = mesh(G.cone4, d, s * 0.16, -0.06, 0, 0.09, 0.22, 0.06); e.rotation.z = -s * 0.25; acc.add(e); }
    for (const s of [-1, 1]) for (const k of [-1, 1]) { const w = mesh(G.box, ink, s * 0.27, -0.42 + k * 0.03, 0.2, 0.16, 0.012, 0.012); w.rotation.z = s * k * 0.15; acc.add(w); }
  } else if (h.acc === "antenna") {
    acc.add(mesh(G.cyl, d, 0, 0.08, 0, 0.018, 0.18, 0.018));
    blink = mesh(G.sph, mat(0xff5a5a, { emissive: 0x551010 }), 0, 0.19, 0, 0.06, 0.06, 0.06); acc.add(blink);
  } else if (h.acc === "beanie") {
    acc.add(mesh(G.sph, d, 0, -0.08, 0, 0.29, 0.16, 0.27));
    acc.add(mesh(G.sph, mat(0xffe066), 0, 0.09, 0, 0.08, 0.08, 0.08));
  } else if (h.acc === "spikes") {
    for (const [x, hh] of [[-0.12, 0.14], [0, 0.2], [0.12, 0.14]]) acc.add(mesh(G.cone, mat(0xffb347), x, hh / 2 - 0.04, -0.02, 0.06, hh, 0.06));
  } else if (h.acc === "prop") {
    acc.add(mesh(G.sph, d, 0, -0.08, 0, 0.28, 0.14, 0.26));
    acc.add(mesh(G.cyl, d, 0, 0.08, 0, 0.015, 0.14, 0.015));
    spin = new THREE.Group(); spin.position.y = 0.15; acc.add(spin);
    spin.add(mesh(G.box, mat(0x4aa8ff), 0, 0, 0, 0.5, 0.02, 0.06)); spin.add(mesh(G.sph, mat(0xff5a5a), 0, 0.01, 0, 0.035, 0.035, 0.035));
  } else if (h.acc === "goggles") {
    acc.add(mesh(G.cyl, mat(0x3a3a44), 0, -0.02, 0, 0.3, 0.06, 0.28));
    for (const s of [-1, 1]) {
      const r = mesh(G.cyl, mat(0x6a5a44), s * 0.1, 0.0, 0.2, 0.085, 0.06, 0.085); r.rotation.x = Math.PI / 2; acc.add(r);
      const l = mesh(G.cyl, mat(0x9ff3ff, { emissive: 0x1a4a50 }), s * 0.1, 0.0, 0.235, 0.06, 0.02, 0.06); l.rotation.x = Math.PI / 2; acc.add(l);
    }
  }
  // the lantern a hero carries once they've got one
  const lantern = lanternModel(); lantern.position.set(0.3, 0.36, 0.12); lantern.scale.setScalar(0.7); lantern.visible = false; body.add(lantern);
  root.userData = { body, feet, spin, blink, lantern, eyes };
  return root;
}
function lanternModel() {
  const g = new THREE.Group();
  g.add(mesh(G.box, mat(0x6b4a1f), 0, 0.17, 0, 0.18, 0.04, 0.18));
  g.add(mesh(G.box, mat(0xffd75a, { emissive: 0xc08a20 }), 0, 0.06, 0, 0.15, 0.2, 0.15));
  g.add(mesh(G.box, mat(0x6b4a1f), 0, -0.05, 0, 0.18, 0.03, 0.18));
  const h = mesh(G.torus, mat(0x6b4a1f), 0, 0.22, 0, 0.06, 0.06, 0.06); g.add(h);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, depthWrite: false, transparent: true, opacity: 0.8 })); glow.scale.setScalar(0.9); glow.position.y = 0.06; g.add(glow);
  return g;
}
function gourdModel() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const o1 = mat(0xff8a1f), o2 = mat(0xff9d3a), k = mat(0x3a1400);
  for (const s of [-1, 1]) body.add(mesh(G.sph, o1, s * 0.15, 0.38, 0, 0.24, 0.32, 0.3));
  const mid = mesh(G.sph, o2, 0, 0.38, 0, 0.26, 0.36, 0.32); body.add(outline(mid, 1.12), mid);
  body.add(mesh(G.cyl, mat(0x3a7a2a), 0, 0.78, 0, 0.04, 0.14, 0.04));
  for (const s of [-1, 1]) { const e = mesh(G.cone4, k, s * 0.11, 0.5, 0.3, 0.07, 0.1, 0.03); e.rotation.z = s * 2.2; e.rotation.x = Math.PI / 2 * 0; body.add(e); }
  for (let i = 0; i < 4; i++) { const t = mesh(G.cone4, k, -0.12 + i * 0.08, 0.27, 0.31, 0.045, 0.07, 0.02); t.rotation.z = i % 2 ? Math.PI : 0; body.add(t); }
  body.add(mesh(G.box, k, 0, 0.27, 0.3, 0.26, 0.03, 0.02));
  for (const s of [-1, 1]) body.add(mesh(G.sph, mat(0x2a1a10), s * 0.17, 0.04, 0.05, 0.11, 0.06, 0.13));
  root.userData = { body };
  return root;
}
function dustModel() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const g1 = mat(0x9a9aa8), g2 = mat(0xb8b8c4);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; body.add(mesh(G.sphLo, g1, Math.cos(a) * 0.22, 0.36 + Math.sin(a) * 0.22, Math.sin(a * 2) * 0.08, 0.16, 0.16, 0.16)); }
  const core = mesh(G.sph, g2, 0, 0.36, 0, 0.27, 0.27, 0.27); body.add(outline(core, 1.1), core);
  for (const s of [-1, 1]) { body.add(mesh(G.sph, mat(0xffffff), s * 0.1, 0.42, 0.22, 0.08, 0.1, 0.05)); body.add(mesh(G.sph, mat(0x000000), s * 0.1, 0.42, 0.27, 0.04, 0.05, 0.02)); }
  root.userData = { body };
  return root;
}
const wingShape = (() => { const s = new THREE.Shape(); s.moveTo(0.08, 0); s.quadraticCurveTo(0.28, 0.24, 0.42, 0.04); s.quadraticCurveTo(0.34, 0, 0.32, -0.1); s.quadraticCurveTo(0.22, -0.04, 0.18, -0.14); s.lineTo(0.08, 0); return new THREE.ShapeGeometry(s); })();
function batModel() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const p1 = mat(0x6e3aa6), p2 = mat(0x5a2a8a, { side: THREE.DoubleSide });
  const b = mesh(G.sph, p1, 0, 0.2, 0, 0.18, 0.18, 0.18); body.add(outline(b, 1.12), b);
  for (const s of [-1, 1]) body.add(mesh(G.cone4, p1, s * 0.1, 0.38, 0, 0.05, 0.12, 0.05));
  const wings = [-1, 1].map(s => { const w = new THREE.Group(); w.position.set(s * 0.1, 0.22, 0); const m = new THREE.Mesh(wingShape, p2); m.scale.set(s, 1, 1); m.rotation.x = -0.3; w.add(m); body.add(w); return w; });
  for (const s of [-1, 1]) body.add(mesh(G.sph, mat(0xffe066, { emissive: 0x806010 }), s * 0.07, 0.22, 0.15, 0.04, 0.04, 0.03));
  for (const s of [-1, 1]) { const f = mesh(G.cone4, mat(0xffffff), s * 0.03, 0.1, 0.16, 0.015, 0.05, 0.015); f.rotation.x = Math.PI; body.add(f); }
  root.userData = { body, wings };
  return root;
}
function spiderModel() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const k = mat(0x1a1a1a);
  const b = mesh(G.sph, k, 0, 0.24, 0, 0.22, 0.2, 0.24); body.add(outline(b, 1.1), b);
  const legs = [];
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
    const L = new THREE.Group(); L.position.set(s * 0.12, 0.24, -0.12 + i * 0.08); L.rotation.y = s * (0.5 - i * 0.33) + (s < 0 ? Math.PI : 0);
    const a = mesh(G.box, k, 0.15, 0.06, 0, 0.3, 0.035, 0.035); a.rotation.z = 0.4; L.add(a);
    const c = mesh(G.box, k, 0.31, -0.06, 0, 0.035, 0.26, 0.035); c.rotation.z = -0.3; L.add(c);
    body.add(L); legs.push(L);
  }
  for (const [x, y] of [[-0.06, 0.3], [0.06, 0.3], [-0.03, 0.24], [0.03, 0.24]]) body.add(mesh(G.sph, mat(0xff3b3b, { emissive: 0x801010 }), x, y, 0.2, 0.03, 0.03, 0.02));
  const thread = mesh(G.cyl, basic(0xffffff, { transparent: true, opacity: 0.5 }), 0, 0, 0, 0.01, 1, 0.01); root.add(thread);
  root.userData = { body, legs, thread };
  return root;
}
function landlordModel() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  // the sheet: a dome that flares to a wavy hem
  const prof = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12; prof.push(new THREE.Vector2(t < 0.35 ? Math.sin(t / 0.35 * Math.PI / 2) * 0.82 : 0.82 + (t - 0.35) * 0.32, 1.55 - t * 1.55)); }
  prof.reverse();
  const sheetGeo = new THREE.LatheGeometry(prof, 20), pos = sheetGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y < 0.12) { const a = Math.atan2(pos.getZ(i), pos.getX(i)); pos.setY(i, y + Math.sin(a * 7) * 0.08); } }
  sheetGeo.computeVertexNormals();
  const sheet = new THREE.Mesh(sheetGeo, mat(0xf2efe6, { side: THREE.DoubleSide })); body.add(outline(sheet, 1.04), sheet);
  const hat = new THREE.Group(); hat.position.y = 1.42; body.add(hat);
  const blk = mat(0x1b1030);
  hat.add(mesh(G.cyl, blk, 0, 0.02, 0, 0.72, 0.07, 0.72));
  hat.add(mesh(G.cyl, blk, 0, 0.36, 0, 0.44, 0.62, 0.44));
  hat.add(mesh(G.cyl, mat(0x7a3cff), 0, 0.12, 0, 0.452, 0.12, 0.452));
  const eyes = [], pupils = [];
  for (const s of [-1, 1]) {
    const e = mesh(G.sph, blk, s * 0.24, 1.05, 0.7, 0.13, 0.16, 0.08); body.add(e); eyes.push(e);
    const p = mesh(G.sph, basic(0xffffff), s * 0.24 + 0.03, 1.08, 0.77, 0.045, 0.045, 0.02); body.add(p); pupils.push(p);
    const br = mesh(G.box, blk, s * 0.24, 1.27, 0.7, 0.3, 0.05, 0.05); br.rotation.z = s * -0.25; body.add(br); eyes.push(br);
  }
  const mono = mesh(G.torus, mat(0xc9a24a), 0.24, 1.05, 0.76, 0.17, 0.17, 0.17); body.add(mono);
  const chain = mesh(G.cyl, mat(0xc9a24a), 0.36, 0.75, 0.74, 0.012, 0.5, 0.012); chain.rotation.z = 0.15; body.add(chain);
  const mouth = mesh(G.sph, blk, 0, 0.72, 0.76, 0.14, 0.08, 0.05); body.add(mouth);
  const ring = new THREE.Group(); ring.position.set(-0.88, 0.62, 0.25); body.add(ring);
  ring.add(mesh(G.torus, mat(0xc9a24a), 0, 0, 0, 0.13, 0.13, 0.13));
  for (let i = 0; i < 3; i++) { const k = new THREE.Group(); k.rotation.z = -0.5 + i * 0.5; k.position.y = -0.12; ring.add(k); k.add(mesh(G.box, mat(0xe9c46a), 0, -0.12, 0, 0.035, 0.24, 0.03)); k.add(mesh(G.box, mat(0xe9c46a), 0.04, -0.21, 0, 0.08, 0.035, 0.03)); }
  root.userData = { body, pupils, mouth, ring, eyes, sheet };
  return root;
}
function fogModel() {
  const root = new THREE.Group();
  const blobs = [];
  for (let i = 0; i < 16; i++) {
    const m = mesh(G.sphLo, basic(0x5a1e8c, { transparent: true, opacity: 0.18 + (i % 4) * 0.06, depthWrite: false }), rand(-2.4, 2.4), rand(0.4, 3), rand(-1.5, 1.5) + 0.6, rand(0.9, 1.6), rand(0.9, 1.6), rand(0.9, 1.6));
    root.add(m); blobs.push(m);
  }
  root.add(mesh(G.sph, basic(0x24063a), 0, 1.6, 0, 1.25, 1.55, 0.9));
  const eyes = [];
  for (const [x, y, r] of [[-0.45, 2.15, 0.36], [0.45, 2.05, 0.28]]) { root.add(mesh(G.sph, basic(0xffffff), x, y, 0.75, r, r * 1.15, 0.15)); const p = mesh(G.sph, basic(0x000000), x, y, 0.88, r * 0.38, r * 0.45, 0.06); root.add(p); eyes.push(p); }
  root.add(mesh(G.sph, basic(0x000000), 0.05, 1.05, 0.72, 0.5, 0.62, 0.2));
  root.add(mesh(G.sph, basic(0xff5fa8), 0.05, 0.75, 0.82, 0.3, 0.16, 0.1));
  root.userData = { blobs, eyes };
  return root;
}
function tinkerModel() {
  const g = new THREE.Group();
  g.add(mesh(G.box, mat(0x2a0e16), 0.25, 1.3, 0, 0.3, 2.6, 2.6));
  for (const s of [-1, 1]) g.add(mesh(G.box, mat(0x8a1a2a), -0.05, 1.3, s * 1.1, 0.25, 2.5, 0.4));
  g.add(mesh(G.box, mat(0x6a1a2a), -0.15, 1.1 / 2, 0, 0.7, 1.1, 2.2));
  const sign = mesh(G.plane, new THREE.MeshBasicMaterial({ map: canvasTex(256, 64, (c, w, h) => { c.fillStyle = "#2a0e16"; c.fillRect(0, 0, w, h); c.fillStyle = "#e9c46a"; c.font = "bold 44px 'Trebuchet MS',sans-serif"; c.textAlign = "center"; c.fillText("TINKER", w / 2, 48); }) }), -0.11, 2.45, 0, 1.6, 0.4, 1);
  sign.rotation.y = -Math.PI / 2; g.add(sign);
  const frog = new THREE.Group(); frog.position.set(-0.3, 1.1, 0); g.add(frog);
  const gr = mat(0x5fa05a);
  frog.add(mesh(G.sph, mat(0x4f8a4a), 0, 0.3, 0, 0.3, 0.32, 0.3));
  const bow = mesh(G.cone4, mat(0xcc3333), -0.25, 0.5, 0, 0.08, 0.2, 0.08); bow.rotation.x = Math.PI / 2; frog.add(bow);
  frog.add(mesh(G.sph, gr, 0, 0.78, 0, 0.32, 0.22, 0.38));
  const pupils = [];
  for (const s of [-1, 1]) { frog.add(mesh(G.sph, gr, -0.08, 0.98, s * 0.18, 0.13, 0.13, 0.13)); frog.add(mesh(G.sph, mat(0xffffff), -0.17, 0.99, s * 0.18, 0.06, 0.1, 0.1)); const p = mesh(G.sph, mat(0x1b1030), -0.23, 0.99, s * 0.18, 0.02, 0.045, 0.045); frog.add(p); pupils.push(p); }
  g.userData = { pupils, frog };
  return g;
}
const CANDY_COLS = [0xff5fa8, 0x5fd0ff, 0xffd23f, 0x8f7bff];
function candyModel(k) {
  const g = new THREE.Group(), m = mat(CANDY_COLS[k % 4], { emissive: CANDY_COLS[k % 4], emissiveIntensity: 0.25 });
  g.add(mesh(G.sph, m, 0, 0, 0, 0.13, 0.13, 0.13));
  for (const s of [-1, 1]) { const c = mesh(G.cone, m, s * 0.18, 0, 0, 0.09, 0.12, 0.09); c.rotation.z = s * Math.PI / 2; g.add(c); }
  return g;
}

// textures for boxes, doors and walls
const qTex = canvasTex(128, 128, (c, w) => { c.fillStyle = "#f2a20a"; c.fillRect(0, 0, w, w); c.strokeStyle = "#8a5000"; c.lineWidth = 10; c.strokeRect(5, 5, w - 10, w - 10); c.fillStyle = "#fff6c9"; c.font = "bold 92px 'Trebuchet MS',sans-serif"; c.textAlign = "center"; c.fillText("?", w / 2 + 3, 98); c.fillStyle = "#8a5000"; for (const [x, y] of [[18, 18], [110, 18], [18, 110], [110, 110]]) c.fillRect(x - 4, y - 4, 8, 8); });
const lTex = canvasTex(128, 128, (c, w) => { c.fillStyle = "#7a3cff"; c.fillRect(0, 0, w, w); c.strokeStyle = "#3a1a8a"; c.lineWidth = 10; c.strokeRect(5, 5, w - 10, w - 10); c.fillStyle = "rgba(255,215,90,.35)"; c.beginPath(); c.arc(64, 68, 40, 0, 7); c.fill(); c.fillStyle = "#6b4a1f"; c.fillRect(46, 30, 36, 8); c.fillStyle = "#ffd75a"; c.fillRect(48, 40, 32, 42); c.fillStyle = "#6b4a1f"; c.fillRect(46, 82, 36, 8); c.fillStyle = "#fff6c9"; c.fillRect(58, 50, 12, 22); });
const brickTex = canvasTex(128, 128, (c, w) => { c.fillStyle = "#7a2a18"; c.fillRect(0, 0, w, w); c.fillStyle = "#c0532f"; for (let r = 0; r < 4; r++) for (let k = -1; k < 3; k++) c.fillRect(k * 64 + (r % 2) * 32 + 3, r * 32 + 3, 58, 26); });
const usedTex = canvasTex(64, 64, (c, w) => { c.fillStyle = "#6a4a30"; c.fillRect(0, 0, w, w); c.strokeStyle = "#3a2410"; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, w - 6); for (const [x, y] of [[12, 12], [52, 12], [12, 52], [52, 52]]) { c.fillStyle = "#3a2410"; c.fillRect(x - 3, y - 3, 6, 6); } });
const plaqueTex = n => canvasTex(128, 48, (c, w, h) => { c.fillStyle = "#c9a24a"; c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, 8); c.fill(); c.fillStyle = "#2b1018"; c.font = "bold 34px 'Trebuchet MS',sans-serif"; c.textAlign = "center"; c.fillText(n, w / 2, 36); });
const plankTex = (a, b) => { const t = canvasTex(128, 128, (c, w) => { c.fillStyle = a; c.fillRect(0, 0, w, w); c.fillStyle = b; for (let i = 0; i < 4; i++) { c.fillRect(0, i * 32, w, 3); c.fillRect((i * 53) % 128, i * 32, 3, 32); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const stripeTex = (a, b) => { const t = canvasTex(64, 64, (c, w) => { c.fillStyle = a; c.fillRect(0, 0, w, w); c.fillStyle = b; c.fillRect(0, 0, 22, w); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const stoneTex = (a, b) => { const t = canvasTex(128, 128, (c, w) => { c.fillStyle = a; c.fillRect(0, 0, w, w); c.strokeStyle = b; c.lineWidth = 4; for (let r = 0; r < 4; r++) for (let k = -1; k < 3; k++) c.strokeRect(k * 64 + (r % 2) * 32 + 2, r * 32 + 2, 60, 28); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const grassTex = (() => { const t = canvasTex(128, 128, (c, w) => { c.fillStyle = "#3fae50"; c.fillRect(0, 0, w, w); for (let i = 0; i < 260; i++) { c.fillStyle = Math.random() < 0.5 ? "#4fc25e" : "#349a45"; c.fillRect(Math.random() * w, Math.random() * w, 3, 6); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
const TEX = {
  hallFloor: plankTex("#8a5a34", "#6b4226"), atticFloor: plankTex("#8a6440", "#6a4a30"), baseFloor: stoneTex("#5e6577", "#454b5a"),
  hallWall: stripeTex("#3a1424", "#44192b"), baseWall: stoneTex("#3d4252", "#2e323e"), atticWall: plankTex("#5a3e28", "#463020"),
};
function repeatMat(tex, color, w, h) { const t = tex.clone(); t.needsUpdate = true; t.repeat.set(w, h); return new THREE.MeshLambertMaterial({ map: t, color }); }

// ---------------------------------------------------------------- themes
const THEMES = {
  yard: { bg: 0x2a1650, fog: [0x2a1650, 22, 70], hemi: [0x9a8aff, 0x2a3a20, 1.6], sun: [0xffd0a0, 1.6], top: 0x46c25a, side: 0x5a3a22 },
  hall: { bg: 0x12060c, fog: [0x12060c, 18, 50], hemi: [0xffd0b0, 0x3a1a10, 1.1], sun: [0xffe0b0, 0.8], top: 0x8a5a34, side: 0x4a2a14 },
  base: { bg: 0x05060c, fog: [0x05060c, 8, 26], hemi: [0x6a7aa0, 0x10131c, 0.18], sun: [0x8090c0, 0.12], top: 0x5e6577, side: 0x3d4252 },
  attic: { bg: 0x1a1024, fog: [0x1a1024, 22, 50], hemi: [0xd0b8ff, 0x3a2a20, 1.3], sun: [0xc0d0ff, 1.0], top: 0x8a6440, side: 0x5a3e28 },
};

// ---------------------------------------------------------------- the room on screen
let world = null; // { group, boxMeshes, ents: Map, items: Map, players: [], ... }
const hemi = new THREE.HemisphereLight(0xffffff, 0x333333, 1), sun = new THREE.DirectionalLight(0xffffff, 1);
sun.position.set(-4, 12, 6); scene.add(hemi, sun, sun.target);

function disposeWorld() {
  if (!world) return;
  scene.remove(world.group);
  world.group.traverse(o => { if (o.isMesh && o.geometry && !Object.values(G).includes(o.geometry) && o.geometry !== wingShape) o.geometry.dispose(); });
  world = null;
}
function boxMesh(b, th) {
  const w = b.x1 - b.x0, h = b.y1 - b.y0, d = b.z1 - b.z0, T = THEMES[th];
  let m;
  if (b.k === "q") m = new THREE.MeshLambertMaterial({ map: qTex, emissive: 0x3a2000 });
  else if (b.k === "l") m = new THREE.MeshLambertMaterial({ map: lTex, emissive: 0x200a40 });
  else if (b.k === "b") m = new THREE.MeshLambertMaterial({ map: brickTex });
  else if (b.k === "u") m = new THREE.MeshLambertMaterial({ map: usedTex });
  else if (b.k === "ground") {
    const top = th === "yard" ? repeatMat(grassTex, 0xffffff, w / 3, d / 3) : th === "hall" ? repeatMat(TEX.hallFloor, 0xffffff, w / 2, d / 2) : th === "base" ? repeatMat(TEX.baseFloor, 0xffffff, w / 2, d / 2) : repeatMat(TEX.atticFloor, 0xffffff, w / 2, d / 2);
    const side = mat(T.side);
    m = [side, side, top, side, side, side];
  } else if (b.k === "wall") {
    const tex = th === "hall" ? TEX.hallWall : th === "base" ? TEX.baseWall : TEX.atticWall;
    m = repeatMat(tex, 0xffffff, Math.max(w, d) / 1.2, h / 1.2);
  } else if (b.k === "hedge") { m = mat(0x2f8a3e); }
  else if (b.k === "porch") { m = [mat(0x5a3418), mat(0x5a3418), repeatMat(TEX.hallFloor, 0xb08060, w / 2, d / 2), mat(0x5a3418), mat(0x6b4226), mat(0x6b4226)]; }
  else if (b.k === "trunk") { m = mat(0x6a3a1c); }
  else if (b.k === "barrel") { m = mat(0x6a4a2a); }
  else if (b.k === "pipe") { m = mat(0x6a7080); }
  else if (b.k === "ledge") { m = th === "yard" ? mat(0x8a6a4a) : mat(0x7a4a2a); }
  else if (b.k === "spike") { return spikeMesh(b); }
  else m = mat(0x8a6a4a);
  const o = mesh(G.box, m, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, -(b.z0 + b.z1) / 2, w, h, d);
  if (b.k === "hedge") { const g = new THREE.Group(); g.add(o); for (let x = b.x0 + 0.5; x < b.x1; x += 1) g.add(mesh(G.sphLo, mat(0x3a9a48), x, b.y1 - 0.05, -(b.z0 + b.z1) / 2, 0.55, 0.32, (b.z1 - b.z0) * 0.6)); return g; }
  if (b.k === "trunk" || b.k === "barrel") { const g = new THREE.Group(); g.add(o); g.add(mesh(G.box, mat(0xc9a24a), o.position.x, b.y1 * 0.6, o.position.z, w + 0.02, 0.08, d + 0.02)); return g; }
  return o;
}
function spikeMesh(b) {
  const g = new THREE.Group(), m = mat(0xc8ccd8);
  g.add(mesh(G.box, mat(0x3a3040), (b.x0 + b.x1) / 2, 0.04, -(b.z0 + b.z1) / 2, b.x1 - b.x0, 0.08, b.z1 - b.z0));
  for (let x = b.x0 + 0.2; x < b.x1; x += 0.4) for (let z = b.z0 + 0.2; z < b.z1; z += 0.4) g.add(mesh(G.cone4, m, x, 0.22, -z, 0.12, 0.36, 0.12));
  return g;
}
function closetMesh(c, W) {
  const g = new THREE.Group(), s = c.side, H = W / 2;
  const x = s * H;
  g.position.set(x, 0, -c.z);
  const wood = mat(0x3a1e0e), door = mat(0x5c3218), dark = mat(0x0e0604);
  g.add(mesh(G.box, dark, s * 0.6, 1.25, 0, 1.1, 2.5, 1.5)); // the inside
  g.add(mesh(G.box, wood, s * 0.05, 2.6, 0, 0.3, 0.3, 2.0)); // the top of the frame
  for (const k of [-1, 1]) g.add(mesh(G.box, wood, s * 0.05, 1.3, k * 0.9, 0.3, 2.6, 0.2));
  const doors = [-1, 1].map(k => {
    const hinge = new THREE.Group(); hinge.position.set(s * 0.1, 0, k * 0.78); g.add(hinge);
    const d = mesh(G.box, door, 0, 1.2, -k * 0.38, 0.08, 2.3, 0.76); hinge.add(d);
    hinge.add(mesh(G.box, mat(0x4a2812), -s * 0.05, 1.7, -k * 0.38, 0.02, 0.7, 0.55));
    hinge.add(mesh(G.box, mat(0x4a2812), -s * 0.05, 0.75, -k * 0.38, 0.02, 0.9, 0.55));
    hinge.add(mesh(G.sph, mat(0xe0b850), -s * 0.06, 1.2, -k * 0.7, 0.04, 0.04, 0.04));
    return { hinge, k };
  });
  const peek = new THREE.Group(); peek.visible = false; g.add(peek);
  for (const k of [-1, 1]) peek.add(mesh(G.sph, basic(0xffffff), -s * 0.02, 1.3, k * 0.06, 0.03, 0.045, 0.03));
  return { g, doors, peek, side: s, z: c.z, open: 1 };
}
function wallDoor(side, z, n, W) {
  const g = new THREE.Group(), s = side;
  g.position.set(s * (W / 2 - 0.02), 0, -z); g.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
  g.add(mesh(G.box, mat(0x2b1018), 0, 1.15, 0, 1.3, 2.4, 0.06));
  g.add(mesh(G.box, mat(0x4e2716), 0, 1.1, 0.03, 1.1, 2.2, 0.06));
  g.add(mesh(G.box, mat(0x3e1d10), 0, 1.6, 0.07, 0.8, 0.7, 0.02));
  g.add(mesh(G.box, mat(0x3e1d10), 0, 0.65, 0.07, 0.8, 0.8, 0.02));
  g.add(mesh(G.sph, mat(0xe0b850), 0.42, 1.1, 0.09, 0.05, 0.05, 0.05));
  g.add(mesh(G.plane, new THREE.MeshBasicMaterial({ map: plaqueTex(String(n).padStart(3, "0")) }), 0, 2.48, 0.04, 0.6, 0.24, 1));
  return g;
}
function exitMesh(s) {
  const g = new THREE.Group(), L = s.L, boss = s.def.boss, porch = C.groundBelow(s, 0, L - 0.4, 50);
  g.position.set(0, porch, -L + 0.01);
  g.add(mesh(G.box, mat(0x2b170c), 0, 1.35, 0, 2.3, 2.7, 0.12));
  const door = mesh(G.box, mat(0x8a4e2a), 0, 1.25, 0.06, 1.9, 2.5, 0.08); g.add(door);
  g.add(mesh(G.plane, new THREE.MeshBasicMaterial({ map: canvasTex(128, 48, (c, w, h) => { c.fillStyle = "#e9c46a"; c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, 8); c.fill(); c.fillStyle = "#3a200f"; c.font = "bold 34px 'Trebuchet MS',sans-serif"; c.textAlign = "center"; c.fillText("EXIT", w / 2, 36); }) }), 0, 2.2, 0.11, 0.9, 0.34, 1));
  g.add(mesh(G.sph, mat(0xffd36b), 0.7, 1.2, 0.12, 0.07, 0.07, 0.07));
  const glow = mesh(G.box, basic(0xffe68c, { transparent: true, opacity: 0.6 }), 0, 0.04, 0.4, 1.8, 0.06, 0.6); g.add(glow);
  const boards = new THREE.Group(); g.add(boards);
  for (const r of [-0.5, 0.45]) { const b = mesh(G.box, mat(0x5a3a20), 0, 1.25 + r, 0.14, 2.2, 0.25, 0.06); b.rotation.z = r * 0.4; boards.add(b); }
  return { g, glow, boards, boss };
}

const DECOR_DOORS_EVERY = 4.6;
function buildWorld(s) {
  disposeWorld();
  const th = s.def.theme, T = THEMES[th], group = new THREE.Group(), W = s.W;
  scene.background = new THREE.Color(T.bg); scene.fog = new THREE.Fog(...T.fog);
  hemi.color.set(T.hemi[0]); hemi.groundColor.set(T.hemi[1]); hemi.intensity = T.hemi[2];
  sun.color.set(T.sun[0]); sun.intensity = T.sun[1];
  world = { group, th, boxes: new Map(), ents: new Map(), items: new Map(), balls: new Map(), lights: [], closets: [], shadows: [], cpLights: [], sconces: [], players: [] };
  for (const b of s.boxes) {
    if (b.hide) continue;
    if (b.k === "wall" && b.end && s.def.theme === "yard") continue;
    const m = boxMesh(b, th); group.add(m); world.boxes.set(b, { m, k: b.k, y: m.position.y });
  }
  // the floor runs on behind the start, so the camera never looks at the void
  const back = mesh(G.box, THEMES[th].side === undefined ? mat(0x333333) : mat(T.side), 0, -1.5, 3, W + (th === "yard" ? 40 : 1), 3, 6); group.add(back);
  if (th !== "yard") { // the first bit of floor behind the start shows the floor texture too
    const top = boxMesh({ k: "ground", x0: -W / 2, x1: W / 2, y0: -0.2, y1: 0, z0: -6, z1: -0.6 }, th); group.add(top);
  }
  for (const c of s.closets) { const cm = closetMesh(c, W); group.add(cm.g); world.closets.push(cm); }
  if (th === "hall") { // numbered doors along both walls, counting up as you walk
    const spots = [];
    for (const side of [-1, 1]) for (let z = 2.5; z < s.L - 2; z += DECOR_DOORS_EVERY) {
      if (s.closets.some(c => c.side === side && Math.abs(c.z - z) < 1.6) || (side > 0 && Math.abs(z - 36) < 2)) continue;
      spots.push([side, z]);
    }
    spots.sort((a, b) => a[1] - b[1]).forEach(([side, z], k) => group.add(wallDoor(side, z, k + 1, W)));
  }
  decorate(s, group, th);
  const ex = exitMesh(s); group.add(ex.g); world.exit = ex;
  for (const d of s.decor) if (d.t === "tinker") { const t = tinkerModel(); t.position.set(d.x, 0, -d.z); group.add(t); world.tinker = t; }
  for (const c of s.cps) {
    const g = new THREE.Group(); g.position.copy(V(c.x, 0, c.z));
    g.add(mesh(G.cyl, mat(0x2a2a3a), 0, 1.1, 0, 0.06, 2.2, 0.06));
    g.add(mesh(G.box, mat(0x2a2a3a), 0, 0.05, 0, 0.5, 0.1, 0.5));
    const lamp = mesh(G.box, mat(0x555566), 0, 2.35, 0, 0.32, 0.36, 0.32); g.add(lamp);
    const light = new THREE.PointLight(0xffe39a, 0, 9, 1.4); light.position.set(0, 2.3, 0); g.add(light);
    group.add(g); world.cpLights.push({ c, lamp, light });
  }
  // the heroes carry a little light of their own (it matters in the dark basement)
  for (let i = 0; i < 2; i++) { const l = new THREE.PointLight(0xffd890, 0, 6, 1.3); group.add(l); world.lights.push(l); }
  for (const e of s.ents) addEntMesh(e);
  for (const it of s.items) addItemMesh(it);
  for (const p of s.players) {
    const m = heroModel(p.hero); group.add(m);
    const bub = mesh(G.sph, new THREE.MeshLambertMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.3, emissive: 0x204060, depthWrite: false }), 0, 0.5, 0, 0.75, 0.75, 0.75); bub.visible = false; m.add(bub);
    world.players.push({ m, bub, shadow: addShadow(0.42) });
  }
  if (s.boss) { const b = landlordModel(); group.add(b); world.boss = { m: b, shadow: addShadow(1.1) }; }
  if (s.def.zoomer) { const f = fogModel(); f.visible = false; group.add(f); world.fog = f; }
  scene.add(group);
}
function addShadow(r) {
  const m = new THREE.Mesh(G.circle, new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2; m.scale.setScalar(r); m.renderOrder = 1; world.group.add(m); world.shadows.push(m); return m;
}
function addEntMesh(e) {
  const m = e.t === "gourd" ? gourdModel() : e.t === "dust" ? dustModel() : e.t === "bat" ? batModel() : spiderModel();
  world.group.add(m); world.ents.set(e, { m, shadow: addShadow(e.r * 1.25) });
}
function addItemMesh(it) {
  let m;
  if (it.t === "candy") m = candyModel(Math.floor(it.ph * 10));
  else if (it.t === "lantern") m = lanternModel();
  if (!m) return;
  world.group.add(m); world.items.set(it, { m, shadow: it.t === "lantern" ? addShadow(0.3) : null });
}
function decorate(s, group, th) {
  const W = s.W, L = s.L;
  if (th === "yard") {
    // the night sky, the moon, trees and the house at the end of the path
    const moon = mesh(G.sph, basic(0xfff6c9), 18, 22, -L - 30, 4, 4, 4); group.add(moon);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.5, depthWrite: false, fog: false })); halo.position.copy(moon.position); halo.scale.setScalar(20); group.add(halo);
    const starGeo = new THREE.BufferGeometry(), pts = [];
    for (let i = 0; i < 400; i++) pts.push(rand(-80, 80), rand(14, 50), -rand(-20, L + 60));
    starGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    group.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.25, fog: false })));
    const grass = mesh(G.box, mat(0x2a6a34), 0, -0.6, -L / 2, 120, 1, L + 80); grass.position.y = -3.2; group.add(grass);
    for (const sd of [-1, 1]) {
      group.add(mesh(G.box, mat(0x2f8a3e), sd * (W / 2 + 0.6), -1.4, -L / 2, 1.2, 3, L + 12));
      for (let z = -4; z < L + 4; z += 2.2) {
        group.add(mesh(G.box, mat(0x3a2440), sd * (W / 2 + 0.35), 0.45, -z, 0.12, 0.9, 0.12));
        if (z + 2.2 < L + 4) group.add(mesh(G.box, mat(0x3a2440), sd * (W / 2 + 0.35), 0.65, -z - 1.1, 0.06, 0.1, 2.2));
      }
      for (let z = -2; z < L + 8; z += rand(5, 8)) {
        const x = sd * rand(W / 2 + 3, W / 2 + 12), tr = new THREE.Group(); tr.position.set(x, 0, -z);
        tr.add(mesh(G.cyl, mat(0x2a1830), 0, 1.4, 0, 0.22, 2.8, 0.22));
        for (const [a, y, l] of [[0.8, 2.2, 1.4], [-0.9, 2.6, 1.2], [0.3, 3, 1]]) { const br = mesh(G.cyl, mat(0x2a1830), Math.sin(a) * l / 2, y, 0, 0.07, l, 0.07); br.rotation.z = -a; tr.add(br); }
        group.add(tr);
      }
      for (let z = 6; z < L; z += rand(7, 12)) group.add(mesh(G.sphLo, mat(0xff8a1f), sd * (W / 2 + 1.2), 0.22, -z, 0.3, 0.24, 0.3));
    }
    // the house
    const house = new THREE.Group(); house.position.set(0, 0, -L - 0.6); group.add(house);
    house.add(mesh(G.box, mat(0x2a1a44), 0, 4, -3, 14, 8, 6));
    const roof = mesh(G.cone4, mat(0x1a1030), 0, 10.2, -3, 10.5, 4.5, 4.6); roof.rotation.y = Math.PI / 4; roof.scale.set(10.5, 4.5, 4.6); house.add(roof);
    house.add(mesh(G.box, mat(0x1a1030), 4.5, 10, -3, 1.2, 3, 1.2));
    for (const [x, y] of [[-4.5, 2.3], [4.5, 2.3], [-4.5, 5.6], [0, 5.6], [4.5, 5.6]]) { house.add(mesh(G.box, basic(0xffd75a), x, y, 0.02, 1.6, 1.8, 0.05)); house.add(mesh(G.box, mat(0x1a1030), x, y, 0.06, 0.12, 1.8, 0.04)); house.add(mesh(G.box, mat(0x1a1030), x, y, 0.06, 1.6, 0.12, 0.04)); }
    house.add(mesh(G.box, mat(0x3a2410), 0, 0.35, 1.5, 4, 0.7, 3));
  } else if (th === "hall") {
    group.add(mesh(G.box, mat(0x7a1a2a), 0, 0.012, -L / 2, 2.2, 0.02, L + 4));
    for (const sd of [-1, 1]) {
      group.add(mesh(G.box, mat(0x24101a), sd * (W / 2 - 0.05), 0.5, -L / 2, 0.1, 1, L + 12)); // wainscot
      for (let z = 4; z < L; z += 9) {
        if (s.closets.some(c => c.side === sd && Math.abs(c.z - z) < 1.2) || (sd > 0 && Math.abs(z - 36) < 2)) continue;
        const sc = new THREE.Group(); sc.position.set(sd * (W / 2 - 0.1), 2.7, -z); group.add(sc);
        sc.add(mesh(G.box, mat(0x3a2a1a), 0, -0.2, 0, 0.1, 0.3, 0.1));
        const bulb = mesh(G.sph, new THREE.MeshLambertMaterial({ color: 0xffe39a, emissive: 0xffc860 }), -sd * 0.08, 0, 0, 0.13, 0.17, 0.13); sc.add(bulb);
        const l = new THREE.PointLight(0xffd8a0, 6, 7, 1.4); l.position.set(-sd * 0.5, 0, 0); sc.add(l);
        world.sconces.push({ bulb, l });
      }
    }
  } else if (th === "base") {
    for (const sd of [-1, 1]) {
      const p = mesh(G.cyl, mat(0x5a6070), sd * (W / 2 - 0.3), 3.0, -L / 2, 0.14, L + 8, 0.14); p.rotation.x = Math.PI / 2; group.add(p);
      const p2 = mesh(G.cyl, mat(0x7a4a30), sd * (W / 2 - 0.55), 2.6, -L / 2, 0.08, L + 8, 0.08); p2.rotation.x = Math.PI / 2; group.add(p2);
      for (let z = 3; z < L; z += 6) group.add(mesh(G.cyl, mat(0x5a6070), sd * (W / 2 - 0.3), 1.5, -z, 0.1, 3, 0.1));
    }
  } else if (th === "attic") {
    for (let z = 6; z <= L + 1; z += 3) for (const sd of [-1, 1]) { const r = mesh(G.box, mat(0x4a3020), sd * 7.2, 5.4, -z, 0.3, 5, 0.3); r.rotation.z = sd * 0.95; group.add(r); }
    group.add(mesh(G.cyl, basic(0xbfd0ff), 0, 3.4, -L - 0.3, 1.1, 0.1, 1.1).rotateX(Math.PI / 2));
    group.add(mesh(G.torus, mat(0x3a2414), 0, 3.4, -L - 0.25, 1.15, 1.15, 1.5));
    for (const [x, z, w, h] of [[-6.5, 12, 1.2, 0.9], [-5.6, 12.8, 0.8, 0.6], [6.5, 12.3, 1.3, 1.1]]) group.add(mesh(G.box, mat(0x8a6a3a), x, h / 2, -z, w, h, w * 0.9));
  }
}

// ---------------------------------------------------------------- particles
const parts = [];
const partGeo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
function burst(x, y, z, col, n = 10, sp = 3, life = 0.6, size = 1) {
  if (!world) return;
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(partGeo, basic(col, { transparent: true })); m.position.copy(V(x, y, z)); m.scale.setScalar(size);
    const a = Math.random() * Math.PI * 2, b = Math.random() * Math.PI - Math.PI / 2, v = rand(sp * 0.3, sp);
    world.group.add(m);
    parts.push({ m, own: true, vx: Math.cos(a) * Math.cos(b) * v, vy: Math.abs(Math.sin(b)) * v + sp * 0.4, vz: Math.sin(a) * Math.cos(b) * v, life, max: life });
  }
}
function stepParts(dt) {
  for (const p of parts) {
    p.life -= dt; p.vy -= 12 * dt;
    p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
    if (p.own) p.m.material.opacity = Math.max(0, p.life / p.max); else p.m.scale.setScalar(Math.max(0.01, p.life / p.max));
    p.m.rotation.x += dt * 6;
  }
  for (const p of parts) if (p.life <= 0) { p.m.parent && p.m.parent.remove(p.m); if (p.own) p.m.material.dispose(); }
  for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1);
}

// ---------------------------------------------------------------- per-frame sync
const yaw = a => Math.atan2(Math.sin(a), -Math.cos(a)); // core facing to three rotation.y
const turn = (cur, tgt, k) => { let d = tgt - cur; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return cur + d * k; };
function placeShadow(sh, x, y, z, r) {
  const g = C.groundBelow(S, x, z, y + 0.05);
  if (g < -50) { sh.visible = false; return; }
  const k = clamp(1 - (y - g) / 6, 0.35, 1);
  sh.visible = true; sh.position.set(x, g + 0.02, -z); sh.scale.setScalar(r * (0.6 + 0.4 * k)); sh.material.opacity = 0.75 * k;
}
let flick = 1;
function sync(dt) {
  const s = S, t = s.t;
  for (const [b, o] of world.boxes) {
    if (b.gone) { if (o.m.visible) { o.m.visible = false; } continue; }
    if (b.k !== o.k) { // ? and L boxes turn into used ones, and refill back
      const fresh = boxMesh(b, world.th); world.group.remove(o.m); world.group.add(fresh); o.m = fresh; o.k = b.k; o.y = fresh.position.y;
    }
    if (o.m.position && "qlbu".includes(b.k)) o.m.position.y = o.y + Math.sin(((b.bump || 0) / 0.16) * Math.PI) * 0.22;
  }
  // heroes
  s.players.forEach((p, i) => {
    const w = world.players[i], m = w.m, u = m.userData;
    m.visible = p.st !== "hidden" && !(p.inv > 0 && p.st === "play" && Math.floor(p.inv * 12) % 3 === 0); // blink while you can't be hurt
    m.position.set(p.x, p.y, -p.z);
    if (p.st === "play" && p.idle > 0.7) p.face = turn(p.face, Math.PI, Math.min(1, dt * 4));
    m.rotation.y = turn(m.rotation.y, yaw(p.face), Math.min(1, dt * 14));
    const moving = p.ground && Math.hypot(p.vx, p.vz) > 0.5, ph = p.walk * 2.4;
    u.feet[0].position.z = 0.04 + (moving ? Math.sin(ph) * 0.1 : 0); u.feet[1].position.z = 0.04 - (moving ? Math.sin(ph) * 0.1 : 0);
    u.body.position.y = moving ? Math.abs(Math.sin(ph)) * 0.05 : 0;
    const sq = p.squish > 0 ? 1 : 0, air = !p.ground && p.st === "play";
    u.body.scale.set(sq ? 1.3 : air ? 0.92 : 1, sq ? 0.62 : air ? 1.08 : 1, sq ? 1.3 : air ? 0.92 : 1);
    if (u.spin) u.spin.rotation.y += dt * 22;
    if (u.blink) u.blink.material.color.set(Math.sin(t * 5) > 0 ? 0xff5a5a : 0xffe066);
    u.lantern.visible = p.lantern;
    w.bub.visible = p.st === "bubble";
    if (p.st === "bubble") { m.rotation.z = Math.sin(t * 2 + i) * 0.2; m.scale.setScalar(0.8); } else { m.rotation.z = 0; m.scale.setScalar(1); }
    if (p.st === "play") placeShadow(w.shadow, p.x, p.y, p.z, 0.45); else w.shadow.visible = false;
    const L = world.lights[i];
    L.position.set(p.x, p.y + 2.2, -(p.z - 1.2)); // up and a little toward the camera, so it lights faces, not just hats
    L.intensity = p.st === "hidden" ? 0 : s.def.dark ? (p.lantern ? 13 : 6) : (p.lantern ? 2 : 0);
    L.distance = p.lantern ? 12 : 8;
  });
  // baddies
  for (const [e, o] of world.ents) {
    const m = o.m, u = m.userData;
    if (!s.ents.includes(e)) { world.group.remove(m); world.group.remove(o.shadow); world.ents.delete(e); continue; }
    m.position.set(e.x, e.y, -e.z);
    m.rotation.y = turn(m.rotation.y, yaw(e.face), Math.min(1, dt * 10));
    if (!e.alive) {
      if (e.squash) { u.body.scale.set(1.4, 0.3, 1.4); } else if (e.flip) { m.rotation.z = Math.PI; m.position.y += e.h; }
      m.traverse(c => { if (c.material && !c.material.transparent && c.material !== INK) { c.material = c.material.clone(); c.material.transparent = true; } });
      m.traverse(c => { if (c.material && c.material !== INK && c.material.transparent) c.material.opacity = Math.max(0, e.dead / 0.6); });
      o.shadow.visible = false; continue;
    }
    if (e.t === "gourd" || e.t === "dust") u.body.position.y = Math.abs(Math.sin(e.ph * 8)) * 0.05;
    if (e.t === "bat") { const f = Math.sin(e.ph * 18) * 0.7; u.wings[0].rotation.z = f; u.wings[1].rotation.z = -f; }
    if (e.t === "spider") {
      u.legs.forEach((l, k) => { l.rotation.x = Math.sin(e.ph * 10 + k) * 0.15; });
      const len = e.y0 + 0.6 - (e.y + 0.4); u.thread.position.y = 0.4 + len / 2; u.thread.scale.y = Math.max(0.01, len);
    }
    if (e.t === "bat" || e.t === "spider" || e.t === "gourd" || e.t === "dust") placeShadow(o.shadow, e.x, e.y, e.z, e.r * 1.3);
  }
  for (const e of s.ents) if (!world.ents.has(e)) addEntMesh(e);
  // items
  for (const [it, o] of world.items) {
    if (!s.items.includes(it)) { world.group.remove(o.m); if (o.shadow) world.group.remove(o.shadow); world.items.delete(it); continue; }
    o.m.position.set(it.x, it.y + (it.t === "candy" && !it.fall ? Math.sin(t * 3 + it.ph) * 0.08 : it.t === "lantern" ? 0.2 : 0), -it.z);
    o.m.rotation.y = t * 2 + it.ph;
    if (o.shadow) placeShadow(o.shadow, it.x, it.y, it.z, 0.3);
  }
  for (const it of s.items) if (!world.items.has(it)) addItemMesh(it);
  // glowballs
  for (const [b, m] of world.balls) if (!s.balls.includes(b)) { world.group.remove(m); world.balls.delete(b); }
  for (const b of s.balls) {
    let m = world.balls.get(b);
    if (!m) { m = new THREE.Group(); m.add(mesh(G.sph, basic(0xffe39a), 0, 0, 0, 0.16, 0.16, 0.16)); const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false })); gl.scale.setScalar(1.1); m.add(gl); world.group.add(m); world.balls.set(b, m); }
    m.position.set(b.x, b.y + 0.18, -b.z);
  }
  // checkpoints
  for (const c of world.cpLights) { if (c.c.lit !== c.on) { c.on = c.c.lit; c.lamp.material = c.on ? new THREE.MeshLambertMaterial({ color: 0xffe39a, emissive: 0xffc860 }) : mat(0x555566); c.light.intensity = c.on ? (s.def.dark ? 22 : 6) : 0; } }
  for (let k = 0; k < s.cps.length; k++) world.cpLights[k].c = s.cps[k];
  // closets swing shut when someone's hiding inside
  for (const c of world.closets) {
    const hid = s.players.some(p => p.st === "hidden" && p.hz === c.z && p.hside === c.side);
    c.open += ((hid ? 0 : 1) - c.open) * Math.min(1, dt * 10);
    for (const d of c.doors) d.hinge.rotation.y = d.k * c.side * c.open * 1.25;
    c.peek.visible = hid && Math.sin(t * 1.3 + c.z) > -0.6;
  }
  // the exit: boarded up until the Landlord's gone
  world.exit.boards.visible = !s.doorOpen; world.exit.glow.visible = s.doorOpen; world.exit.glow.material.opacity = 0.35 + 0.25 * Math.sin(t * 3);
  // Tinker watches whoever's nearest
  if (world.tinker) {
    const near = s.players.filter(p => p.st === "play").sort((a, b) => Math.abs(a.z - 36) - Math.abs(b.z - 36))[0];
    const look = near ? clamp((near.z - 36) / 5, -1, 1) : 0;
    world.tinker.userData.pupils.forEach(p => { p.position.z = (p.position.z > 0 ? 0.18 : -0.18) - look * 0.05; });
    world.tinker.userData.frog.rotation.z = Math.sin(t * 1.5) * 0.04;
  }
  // the hallway lights flicker while the fog face is coming
  if (s.def.zoomer) {
    const z = s.zoom, warn = z.st === "warn" || z.st === "go";
    if (warn) { if (Math.random() < dt * 14) flick = Math.random() < 0.5 ? 0.08 : 1; } else flick = 1;
    for (const sc of world.sconces) { sc.l.intensity = 6 * flick; sc.bulb.material.emissive.setHex(flick > 0.5 ? 0xffc860 : 0x221808); }
    hemi.intensity = THEMES.hall.hemi[2] * (warn ? 0.25 + 0.75 * (flick > 0.5 ? 0.6 : 0.1) : 1);
    world.fog.visible = z.st === "go";
    if (z.st === "go") {
      world.fog.position.set(0, 0, -z.z);
      world.fog.userData.blobs.forEach((b, k) => { b.position.y += Math.sin(t * 20 + k) * 0.02; b.rotation.y += dt * (k % 2 ? 2 : -2); });
      world.fog.userData.eyes.forEach((e, k) => { e.position.x = (k ? 0.45 : -0.45) + Math.sin(t * (40 - k * 3)) * 0.08; });
    }
  }
  // the Landlord
  if (s.boss) {
    const B = s.boss, w = world.boss, m = w.m, u = m.userData;
    m.visible = !(B.inv > 0 && Math.floor(B.inv * 20) % 2 && B.st !== "dead");
    m.position.set(B.x + (B.st === "wind" ? Math.sin(t * 60) * 0.06 : 0), B.y + (B.st === "float" ? Math.sin(t * 3) * 0.05 : 0), -B.z);
    m.rotation.y = turn(m.rotation.y, yaw(B.face), Math.min(1, dt * 6));
    if (B.st === "dead") { m.rotation.y += t * 0.2; m.rotation.z = Math.sin(t * 8) * 0.3; }
    const mad = B.st === "wind" || B.st === "dive" || B.st === "sweep";
    u.pupils.forEach(p => p.material.color.set(mad ? 0xff4040 : 0xffffff));
    u.mouth.scale.set(mad ? 0.18 : 0.14, mad ? 0.14 : 0.07, 0.05);
    u.ring.rotation.z = Math.sin(t * 4) * 0.25;
    u.sheet.rotation.y = Math.sin(t * 2) * 0.06;
    placeShadow(w.shadow, B.x, B.y, B.z, B.st === "wind" ? 1.6 : 1.2);
    w.shadow.material.opacity = B.st === "wind" ? 0.9 : w.shadow.material.opacity;
  }
}

// ---------------------------------------------------------------- the follow camera
// Seen from above and behind; frames both players and pulls back as they spread out.
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function camTarget(s, out, look) {
  const sp = s.cam.spread, boss = !!s.boss;
  let cz = s.cam.z, cx = s.cam.x * 0.6;
  if (boss) { cz = clamp(cz * 0.5 + 3.2, 3, 6); cx = s.cam.x * 0.35; }
  else cz = clamp(cz, 2.5, s.L - 2.5);
  const back = boss ? 11 + sp * 0.25 : 6.8 + sp * 0.42, up = boss ? 11.5 + sp * 0.25 : 6.6 + sp * 0.4;
  out.copy(V(cx, up, cz - back));
  look.copy(V(cx * 1.1, 0.4, cz + (boss ? 3.6 : 2.2)));
}
function updateCamera(dt, snap) {
  const tp = new THREE.Vector3(), tl = new THREE.Vector3();
  camTarget(S, tp, tl);
  const k = snap ? 1 : Math.min(1, dt * 5);
  camPos.lerp(tp, k); camLook.lerp(tl, k);
  camera.position.copy(camPos);
  if (S.shake > 0) camera.position.add(new THREE.Vector3(rand(-1, 1), rand(-1, 1), 0).multiplyScalar(S.shake));
  camera.lookAt(camLook);
}

// ---------------------------------------------------------------- events from the rules: sound and sparkle
function drainEvents() {
  for (const e of S.ev) {
    switch (e.k) {
      case "jump": sfx("jump"); break;
      case "stomp": sfx("stomp"); burst(e.x, e.y, e.z, 0xffffff, 10, 3.5, 0.45); break;
      case "kill": burst(e.x, e.y, e.z, 0xffffff, 6, 2.5, 0.4); break;
      case "boing": sfx("boing"); break;
      case "candy": sfx("candy"); burst(e.x, e.y + (e.pop ? 0.6 : 0), e.z, 0xff8fd1, 8, 2.5, 0.4); if (e.pop) popCandy(e); break;
      case "power": sfx("power"); burst(e.x, e.y, e.z, 0xffd75a, 14, 3.5, 0.6); break;
      case "hurt": sfx("hurt"); burst(e.x, e.y + 0.5, e.z, 0xff5a7a, 8, 3, 0.5); break;
      case "pop": sfx("pop"); burst(e.x, e.y + 0.5, e.z, new THREE.Color(e.c).getHex(), 14, 4, 0.6, 1.4); break;
      case "unpop": sfx("pop"); burst(e.x, e.y + 0.5, e.z, 0xbfe8ff, 12, 3, 0.4); break;
      case "bump": sfx("bump"); break;
      case "brk": sfx("brk"); burst(e.x, e.y, e.z, 0xc0532f, 16, 4, 0.8, 1.8); break;
      case "cp": sfx("cp"); burst(e.x, 2.4, e.z, 0xffe9a0, 16, 3, 0.7); break;
      case "door": sfx("door"); break;
      case "throw": sfx("throw"); break;
      case "fizz": burst(e.x, e.y, e.z, 0xffd75a, 6, 1.6, 0.3); break;
      case "rumble": sfx("rumble"); break;
      case "whoosh": sfx("whoosh"); break;
      case "fanfare": sfx("fanfare"); break;
      case "boss": sfx("boss"); break;
      case "bossHit": sfx("bossHit"); burst(e.x, e.y, e.z, 0xffffff, 18, 5, 0.6, 1.5); break;
      case "spawn": sfx("spawn"); break;
      case "refill": burst(e.x, e.y - 0.5, e.z, 0xffd75a, 8, 2, 0.4); break;
    }
  }
  S.ev.length = 0;
}
function popCandy(e) {
  const m = candyModel(2); m.position.copy(V(e.x, e.y + 0.3, e.z)); world.group.add(m);
  parts.push({ m, vx: 0, vy: 6, vz: 0, life: 0.55, max: 0.55 });
}

// ---------------------------------------------------------------- HUD
const thumbs = {};
function makeThumbs() {
  if (Object.keys(thumbs).length) return;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(160, 160); const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  sc.add(new THREE.HemisphereLight(0xffffff, 0x554466, 2.2)); const dl = new THREE.DirectionalLight(0xffffff, 1.4); dl.position.set(1, 2, 3); sc.add(dl);
  cam.position.set(0.9, 1.1, 2.6); cam.lookAt(0, 0.5, 0);
  for (const h of C.HEROES) {
    const m = heroModel(h); m.rotation.y = 0.35; sc.add(m);
    r.render(sc, cam); thumbs[h.id] = r.domElement.toDataURL();
    sc.remove(m);
  }
  r.dispose(); r.forceContextLoss && r.forceContextLoss();
}
const thumb = (h, cls = "") => `<img class="${cls}" alt="" src="${thumbs[h.id] || ""}">`;
function buildCards() {
  makeThumbs();
  const wrap = $("cards"); wrap.innerHTML = "";
  S.players.forEach((p, i) => {
    const d = document.createElement("div"); d.className = "pcard p" + i; d.id = "card" + i;
    d.innerHTML = `${thumb(p.hero)}<div><div class="nm">${p.hero.name}</div><div class="hearts"></div><div class="candy"></div></div><div class="tip" hidden></div>`;
    wrap.append(d);
  });
}
const labels = new Map();
function label(key, html, cls, pos) {
  let el = labels.get(key);
  if (!el) { el = document.createElement("div"); el.className = "lbl " + cls; $("labels").append(el); labels.set(key, el); }
  if (el._h !== html) { el.innerHTML = html; el._h = html; }
  const v = pos.clone().project(camera);
  const on = v.z < 1 && v.x > -1.1 && v.x < 1.1 && v.y > -1.1 && v.y < 1.1;
  el.style.display = on ? "" : "none";
  if (on) { el.style.left = ((v.x + 1) / 2 * innerWidth).toFixed(1) + "px"; el.style.top = ((1 - v.y) / 2 * innerHeight).toFixed(1) + "px"; }
  el._seen = true;
}
const popKey = i => NPLAYERS === 1 ? "Space" : i ? "Enter" : "Space";
function updateHUD() {
  const s = S;
  s.players.forEach((p, i) => {
    const c = $("card" + i); if (!c) return;
    const hearts = "♥".repeat(Math.max(0, p.st === "bubble" ? 0 : p.hearts)) + `<i>${"♥".repeat(C.HEARTS - Math.max(0, p.st === "bubble" ? 0 : p.hearts))}</i>` + (p.lantern ? " 🏮" : "");
    const h = c.querySelector(".hearts"); if (h._h !== hearts) { h.innerHTML = hearts; h._h = hearts; }
    c.querySelector(".candy").textContent = "🍬 × " + p.candy;
    const tip = c.querySelector(".tip"), msg = p.st === "bubble" ? `Press ${popKey(i)} to pop out!` : p.st === "hidden" ? "Hiding in a closet!" : "";
    tip.hidden = !msg; tip.textContent = msg;
  });
  // floating labels: player tags, signs, Tinker
  for (const el of labels.values()) el._seen = false;
  if (NPLAYERS > 1) s.players.forEach((p, i) => { if (p.st !== "hidden") label("p" + i, `<span style="color:${p.hero.c}">P${i + 1}</span>`, "tag", V(p.x, p.y + 1.45 + (p.st === "bubble" ? 0.4 : 0), p.z)); });
  for (const [k, sg] of s.signs.entries()) if (s.players.some(p => Math.hypot(p.x - sg.x, p.z - sg.z) < 5)) label("sign" + k, sg.text, "say", V(sg.x, 1.9, sg.z));
  if (world.tinker && s.players.some(p => Math.abs(p.z - 36) < 4) && Math.sin(s.t * 1.5) > 0.2) label("tinker", "♪ ribbit ♪", "say", V(2.2, 3.2, 36));
  for (const [k, el] of labels) if (!el._seen) { el.remove(); labels.delete(k); }
  const ban = $("banner");
  if (s.banner > 0) { ban.hidden = false; ban.style.opacity = Math.min(1, s.banner); $("bannerSmall").textContent = "DOOR " + (s.ri + 1); $("bannerBig").textContent = s.def.name; } else ban.hidden = true;
  $("hide").hidden = !(s.def.zoomer && s.zoom.st === "warn");
  if (!$("hide").hidden) ban.hidden = true;
  const B = s.boss;
  $("bossbar").hidden = !(B && B.st !== "intro" && B.st !== "dead");
  if (B) $("bossHp").style.width = (100 * Math.max(0, B.hp) / B.max) + "%";
  const quote = $("quote");
  quote.hidden = !(B && B.st === "intro" && B.t > 0.5); if (!quote.hidden) quote.textContent = "\"Who's been stomping in MY house?!\"";
  const hint = $("hint");
  let ht = "";
  if (B && (B.st === "float" || B.st === "wind") && B.hp === B.max && s.t < 16) ht = "When he swoops down low, jump on his hat!";
  else if (B && B.st === "dead") ht = "You did it! Head out the door!";
  else if (s.def.dark && s.t < 6) ht = "Bonk the purple box for a lantern. Throw its light with " + (NPLAYERS > 1 ? "F (P1) or / (P2)" : "F") + "!";
  hint.hidden = !ht; hint.textContent = ht;
}

// ---------------------------------------------------------------- screens and flow
let mode = "title", NPLAYERS = 1, picks = [0, 2], S = null, titleWorld = false;
const SCREENS = ["title", "pick", "doorsScr", "pause", "done"];
function showOnly(id) { for (const sc of SCREENS) $(sc).hidden = sc !== id; }
function keysHTML(i) {
  if (NPLAYERS === 1) return "Move <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or the arrows · Jump <kbd>Space</kbd><br>Throw light <kbd>F</kbd> · Hide: walk into a closet";
  return i === 0 ? "Move <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> · Jump <kbd>Space</kbd><br>Throw light <kbd>F</kbd>"
    : "Move <kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd> · Jump <kbd>Enter</kbd><br>Throw light <kbd>/</kbd>";
}
function buildPick() {
  makeThumbs();
  const wrap = $("pickPanels"); wrap.innerHTML = ""; wrap.classList.toggle("two", NPLAYERS > 1);
  for (let i = 0; i < NPLAYERS; i++) {
    const pan = document.createElement("div"); pan.className = "panel";
    pan.innerHTML = `<h3>${NPLAYERS > 1 ? "Player " + (i + 1) : "Pick your hero"}</h3>`;
    const hs = document.createElement("div"); hs.className = "heroes";
    C.HEROES.forEach((h, k) => {
      const b = document.createElement("button"); b.className = "hero" + (picks[i] === k ? " sel" : ""); b.dataset.p = i; b.dataset.h = h.id;
      b.disabled = NPLAYERS > 1 && picks[1 - i] === k;
      b.innerHTML = thumb(h) + h.name;
      b.onclick = () => { picks[i] = k; sfx("candy"); buildPick(); };
      hs.append(b);
    });
    pan.append(hs);
    const k = document.createElement("div"); k.className = "keys"; k.innerHTML = keysHTML(i); pan.append(k);
    wrap.append(pan);
  }
}
function buildDoors() {
  const list = $("doorList"); list.innerHTML = "";
  C.ROOMS.forEach((R, i) => {
    const b = document.createElement("button"); b.className = "door" + (R.boss ? " boss" : ""); b.dataset.door = i + 1;
    const open = i < save.open || (TEST && Q.has("all"));
    b.disabled = !open;
    b.innerHTML = `<span class="plq">Door ${i + 1}</span><span class="knob"></span>${open ? "" : '<span class="lock">🔒</span>'}${save.cleared.includes(i) ? '<span class="star">★ cleared</span>' : ""}<span class="nm">${R.name}</span>`;
    b.onclick = () => { ac(); startRoom(i); };
    list.append(b);
  });
}
function fadeTo(fn) {
  const f = $("fade"); f.classList.add("on");
  setTimeout(() => { fn(); requestAnimationFrame(() => f.classList.remove("on")); }, TEST ? 30 : 380);
}
function startRoom(ri) {
  fadeTo(() => {
    S = C.makeGame({ room: ri, n: NPLAYERS, picks, seed: (Math.random() * 1e9) | 0 });
    titleWorld = false;
    buildWorld(S); buildCards(); updateCamera(0, true);
    for (const el of labels.values()) el.remove(); labels.clear();
    playSong(S.def.song);
    mode = "play"; doneAt = 0; showOnly(null);
    $("hud").hidden = false; $("hudBtns").hidden = false;
    canvas.focus();
  });
}
function togglePause() {
  if (mode === "play") { mode = "pause"; $("pauseKeys").innerHTML = S.players.map((p, i) => (NPLAYERS > 1 ? `<b>${p.hero.name}:</b> ` : "") + keysHTML(i)).join("<br><br>"); showOnly("pause"); }
  else if (mode === "pause") { mode = "play"; showOnly(null); last = performance.now(); }
}
function toMenu(id) { $("confetti").innerHTML = ""; mode = "menu"; $("hud").hidden = true; $("hudBtns").hidden = true; showOnly(id); }
let doneAt = 0;
function showDone() {
  mode = "done"; $("hud").hidden = true; $("hudBtns").hidden = true;
  const ri = S.ri, boss = S.def.boss, next = C.ROOMS[ri + 1];
  if (!save.cleared.includes(ri)) save.cleared.push(ri);
  save.open = Math.max(save.open, Math.min(C.ROOMS.length, ri + 2)); store();
  $("doneTitle").textContent = boss ? "You beat the Landlord!" : `Door ${ri + 1} cleared!`;
  $("doneSub").textContent = boss ? `Chapter 1 is done and Stomp House is yours. ${NPLAYERS > 1 ? "Nice teamwork!" : "Nice stomping!"}` : `Next up: Door ${ri + 2}, ${next.name}`;
  const top = Math.max(...S.players.map(p => p.candy));
  const t = $("tally"); t.innerHTML = "";
  S.players.forEach(p => {
    const d = document.createElement("div"); d.className = "tcard";
    d.innerHTML = `${thumb(p.hero)}<div><b>${p.hero.name}</b></div><div>🍬 ${p.candy} candy</div><div>👟 ${p.stomps} stomps</div>${S.players.length > 1 && p.candy === top && top > 0 ? '<div class="crown">👑 Candy champ!</div>' : ""}`;
    t.append(d);
  });
  $("nextDoor").hidden = !!boss; $("doneTitleBtn").hidden = !boss;
  showOnly("done");
  if (boss) confetti();
}
function confetti() {
  const box = $("confetti"); box.innerHTML = "";
  const cols = ["#ffcc33", "#7a3cff", "#ff5fa8", "#5fd0ff", "#4fd16a", "#ff9a3c"];
  for (let i = 0; i < 90; i++) {
    const c = document.createElement("i"); c.style.left = rand(0, 100) + "vw"; c.style.background = cols[i % cols.length];
    c.style.animationDuration = rand(2.2, 4.5) + "s"; c.style.animationDelay = rand(0, 1.5) + "s"; box.append(c);
  }
  setTimeout(() => { box.innerHTML = ""; }, 6500);
}
function showTitle() {
  // the yard and the house behind the title, with the whole cast out front
  S = C.makeGame({ room: 0, n: 0 }); S.ents.length = 0; S.items.length = 0;
  S.boxes = S.boxes.filter(b => !"qlb".includes(b.k));
  buildWorld(S); titleWorld = true;
  const z0 = S.L - 3.5;
  C.HEROES.forEach((h, i) => { const m = heroModel(h); m.position.set(-3.6 + i * 1.2, 0.7, -(z0 + Math.abs(i - 3) * 0.25)); m.userData.y0 = 0.7; world.group.add(m); m.userData.bob = i; world.cast = (world.cast || []).concat(m); });
  const g = gourdModel(); g.position.set(-3.2, 0, -(z0 - 4)); g.rotation.y = 0.5; world.group.add(g);
  const b = batModel(); b.position.set(4.5, 3.2, -(z0 - 1)); world.group.add(b); world.titleBat = b;
  for (const el of labels.values()) el.remove(); labels.clear();
  mode = "title"; showOnly("title"); $("hud").hidden = true; $("hudBtns").hidden = true;
}
function titleFrame(t) {
  const z0 = S.L - 3.5;
  camera.position.copy(V(Math.sin(t * 0.15) * 2, 2.6, z0 - 10));
  camera.lookAt(V(0, 3.4, z0 + 4));
  (world.cast || []).forEach(m => { const k = m.userData.bob; const j = Math.max(0, Math.sin(t * 2.2 + k * 0.9)); m.position.y = m.userData.y0 + j * j * 0.5; m.rotation.y = Math.sin(t * 0.8 + k) * 0.35; if (m.userData.spin) m.userData.spin.rotation.y += 0.3; });
  if (world.titleBat) { world.titleBat.position.x = 5.5 + Math.sin(t * 0.9) * 1.5; world.titleBat.position.y = 2.4 + Math.sin(t * 2.4) * 0.2; const f = Math.sin(t * 18) * 0.7; world.titleBat.userData.wings[0].rotation.z = f; world.titleBat.userData.wings[1].rotation.z = -f; }
}

$("one").onclick = () => { ac(); sfx("candy"); NPLAYERS = 1; buildPick(); showOnly("pick"); mode = "menu"; };
$("two").onclick = () => { ac(); sfx("candy"); NPLAYERS = 2; if (picks[0] === picks[1]) picks[1] = (picks[0] + 1) % C.HEROES.length; buildPick(); showOnly("pick"); mode = "menu"; };
$("pickBack").onclick = () => showTitle();
$("pickGo").onclick = () => { buildDoors(); showOnly("doorsScr"); };
$("doorsBack").onclick = () => { buildPick(); showOnly("pick"); };
$("resume").onclick = togglePause;
$("restart").onclick = () => startRoom(S.ri);
$("toDoors").onclick = () => { buildDoors(); toMenu("doorsScr"); };
$("pauseBtn").onclick = () => { $("pauseBtn").blur(); togglePause(); };
$("muteBtn").onclick = () => { muted = !muted; $("muteBtn").textContent = muted ? "🔇 Sound" : "🔊 Sound"; $("muteBtn").blur(); };
$("nextDoor").onclick = () => startRoom(S.ri + 1);
$("doneDoors").onclick = () => { buildDoors(); toMenu("doorsScr"); };
$("doneTitleBtn").onclick = () => { $("confetti").innerHTML = ""; showTitle(); };
document.addEventListener("click", e => { if (e.target.closest("button") && mode === "play") e.target.closest("button").blur(); });

// ---------------------------------------------------------------- the loop
let last = performance.now(), acc = 0, clock = 0;
function stepOnce() {
  C.step(S, S.players.map((p, i) => readInput(i)), C.STEP);
  HIT.clear();
}
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
  if (mode === "play" && S && !titleWorld) {
    acc += dt; let n = 0;
    while (acc >= C.STEP && n < 12) { stepOnce(); acc -= C.STEP; n++; }
    if (n >= 12) acc = 0;
    if (S.finished && !doneAt) doneAt = clock + (TEST ? 0.05 : 0.9);
    if (doneAt && clock >= doneAt) { doneAt = 0; showDone(); }
  }
  if (S && world) {
    if (titleWorld) titleFrame(clock);
    else { drainEvents(); sync(dt); updateCamera(dt, false); updateHUD(); }
    stepParts(dt);
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
showTitle();
requestAnimationFrame(frame);

// ---------------------------------------------------------------- test hooks
if (TEST) window.__sh3 = {
  get S() { return S; }, get mode() { return mode; }, get world() { return world; }, C, FAKE, HIT, KEYS,
  get drawn() { return renderer.info.render.triangles; },
  start(ri, n = 2) { NPLAYERS = n; picks = [0, 2]; S = C.makeGame({ room: ri, n, picks, seed: 5 }); titleWorld = false; buildWorld(S); buildCards(); updateCamera(0, true); mode = "play"; showOnly(null); $("hud").hidden = false; $("hudBtns").hidden = false; },
  sim(sec) { const n = Math.round(sec / C.STEP); for (let i = 0; i < n && mode === "play"; i++) stepOnce(); },
  set god(v) { if (S) S.god = new Set(v ? ["ent", "spike", "boss", "zoom"] : []); },
  teleport(i, x, z, y) { const p = S.players[i]; p.x = x; p.z = z; p.y = y ?? Math.max(0, C.groundBelow(S, x, z, 0.8)); p.vx = p.vy = p.vz = 0; p.st = "play"; S.cam.z = z; S.cam.x = x; },
};
