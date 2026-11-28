import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

/* ============================================================
   ASILE — Nuit 13
   Jeu d'horreur 3D — Three.js, audio procédural WebAudio
   ============================================================ */

// ---------- Carte (grille) ----------
// '#' mur · '.' sol · 'S' spawn · 'E' sortie
const MAP = [
  "#######################",
  "#S....#.......#....B..#",
  "#.###.#.#####.#.#####.#",
  "#.#.....#...#...#...#.#",
  "#.#.###.#.#.#####.#.#.#",
  "#...#...#.#.....#.#.#.#",
  "###.#.###.#####.#.#.#.#",
  "#...#.....#...#.#.#...#",
  "#.#####.###.#.#.#.###.#",
  "#.#...#...#.#.#.#...#.#",
  "#.#.#.###.#.#.#.###.#.#",
  "#...#.....#...#.....#.#",
  "#.###.#####.###.#####.#",
  "#.#.........#.....#...#",
  "#.#.#######.#####.#.###",
  "#...#.....#.#...#.#...#",
  "#####.###.#.#.#.#.###.#",
  "#.....#...#.#.#.#.....#",
  "#.#####.###.#.#.#####.#",
  "#.............#......E#",
  "#######################",
];
const ROWS = MAP.length, COLS = MAP[0].length;
const CELL = 3, WALL_H = 3.4;
const FUSES_NEEDED = 4;

// ---------- Helpers grille ----------
function cellAt(c, r) { return (r < 0 || r >= ROWS || c < 0 || c >= COLS) ? '#' : MAP[r][c]; }
function isSolidCell(c, r) { return cellAt(c, r) === '#'; }
function worldToCellX(x) { return Math.floor(x / CELL); }
function worldToCellZ(z) { return Math.floor(z / CELL); }
function cellCenterX(c) { return (c + 0.5) * CELL; }
function cellCenterZ(r) { return (r + 0.5) * CELL; }

function lineOfSight(x1, z1, x2, z2) {
  // DDA entre deux points du monde : false si un mur coupe le trajet
  let c = worldToCellX(x1), r = worldToCellZ(z1);
  const c2 = worldToCellX(x2), r2 = worldToCellZ(z2);
  const dx = x2 - x1, dz = z2 - z1;
  const steps = Math.ceil(Math.hypot(dx, dz) / (CELL * 0.4));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const nc = worldToCellX(x1 + dx * t), nr = worldToCellZ(z1 + dz * t);
    if (nc === c && nr === r) continue;
    if (isSolidCell(nc, nr)) return false;
    c = nc; r = nr;
  }
  return true;
}

function bfsPath(fromC, fromR, toC, toR) {
  if (isSolidCell(toC, toR) || isSolidCell(fromC, fromR)) return null;
  const key = (c, r) => r * COLS + c;
  const startK = key(fromC, fromR), goalK = key(toC, toR);
  if (startK === goalK) return [];
  const prev = new Map([[startK, -1]]);
  const q = [[fromC, fromR]];
  const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
  while (q.length) {
    const [c, r] = q.shift();
    const k = key(c, r);
    if (k === goalK) {
      const path = [];
      let cur = k;
      while (cur !== startK && cur !== -1) {
        path.push({ c: cur % COLS, r: Math.floor(cur / COLS) });
        cur = prev.get(cur);
      }
      path.reverse();
      return path.map(p => ({ x: cellCenterX(p.c), z: cellCenterZ(p.r) }));
    }
    for (const [dc, dr] of dirs) {
      const nc = c + dc, nr = r + dr, nk = key(nc, nr);
      if (isSolidCell(nc, nr) || prev.has(nk)) continue;
      prev.set(nk, k);
      q.push([nc, nr]);
    }
  }
  return null;
}

// ---------- Rendu de base ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.FogExp2(0x010102, 0.085);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 120);
scene.add(camera);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- Textures procédurales ----------
function makeCanvas(w, h, fn) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  fn(cv.getContext('2d'), w, h);
  const tx = new THREE.CanvasTexture(cv);
  tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
  return tx;
}
function noiseOver(ctx, w, h, n, alpha) {
  for (let i = 0; i < n; i++) {
    const v = Math.random() * 60;
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}
function stains(ctx, w, h, n, color) {
  for (let i = 0; i < n; i++) {
    const x = Math.random() * w, y = Math.random() * h, rr = 6 + Math.random() * 30;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, rr, 0, 7); ctx.fill();
  }
}

const wallTex = makeCanvas(256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#4c4a45'; ctx.fillRect(0, 0, w, h);
  noiseOver(ctx, w, h, 5000, 0.25);
  stains(ctx, w, h, 14, 'rgba(20,16,10,0.35)');
  ctx.strokeStyle = 'rgba(30,28,24,0.8)'; ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) { // fissures
    ctx.beginPath();
    let x = Math.random() * w, y = 0;
    ctx.moveTo(x, y);
    while (y < h) { x += (Math.random() - 0.5) * 30; y += 12 + Math.random() * 22; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  // carrelage bas du mur
  ctx.fillStyle = 'rgba(38,36,33,0.9)'; ctx.fillRect(0, h * 0.7, w, h * 0.3);
  ctx.strokeStyle = 'rgba(18,17,15,1)'; ctx.lineWidth = 1;
  for (let x = 0; x <= w; x += 32) { ctx.beginPath(); ctx.moveTo(x, h * 0.7); ctx.lineTo(x, h); ctx.stroke(); }
});
wallTex.repeat.set(1, 1);

const floorTex = makeCanvas(256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#33312d'; ctx.fillRect(0, 0, w, h);
  noiseOver(ctx, w, h, 6000, 0.3);
  stains(ctx, w, h, 20, 'rgba(12,10,8,0.5)');
  stains(ctx, w, h, 3, 'rgba(70,10,10,0.35)');
  ctx.strokeStyle = 'rgba(20,19,17,1)'; ctx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath(); ctx.moveTo(i * w / 4, 0); ctx.lineTo(i * w / 4, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * h / 4); ctx.lineTo(w, i * h / 4); ctx.stroke();
  }
});
floorTex.repeat.set(COLS, ROWS);

const ceilTex = makeCanvas(128, 128, (ctx, w, h) => {
  ctx.fillStyle = '#26251f'; ctx.fillRect(0, 0, w, h);
  noiseOver(ctx, w, h, 2500, 0.2);
  stains(ctx, w, h, 10, 'rgba(10,8,6,0.5)');
});
ceilTex.repeat.set(COLS, ROWS);

const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.95, metalness: 0.02 });
const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9 });
const ceilMat = new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 1 });

// ---------- Construction du niveau ----------
const wallGeo = new THREE.BoxGeometry(CELL, WALL_H, CELL);
const floorCells = [];
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    const ch = MAP[r][c];
    if (ch === '#') {
      const m = new THREE.Mesh(wallGeo, wallMat);
      m.position.set(cellCenterX(c), WALL_H / 2, cellCenterZ(r));
      m.castShadow = true; m.receiveShadow = true;
      scene.add(m);
    } else {
      floorCells.push({ c, r, ch });
    }
  }
}
const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(COLS * CELL, ROWS * CELL), floorMat);
floorMesh.rotation.x = -Math.PI / 2;
floorMesh.position.set(COLS * CELL / 2, 0, ROWS * CELL / 2);
floorMesh.receiveShadow = true;
scene.add(floorMesh);

const ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(COLS * CELL, ROWS * CELL), ceilMat);
ceilMesh.rotation.x = Math.PI / 2;
ceilMesh.position.set(COLS * CELL / 2, WALL_H, ROWS * CELL / 2);
scene.add(ceilMesh);

// Lumières ambiantes très faibles
scene.add(new THREE.HemisphereLight(0x2a2f38, 0x0a0a0c, 0.14));
const moon = new THREE.DirectionalLight(0x33404f, 0.08);
moon.position.set(20, 40, 10);
scene.add(moon);

// Néons clignotants au plafond
const lampSpots = floorCells.filter(() => Math.random() < 0.10).slice(0, 12);
const flickerLights = [];
for (const s of lampSpots) {
  const l = new THREE.PointLight(0xbfd4c2, 0.0, 9, 2);
  l.position.set(cellCenterX(s.c), WALL_H - 0.25, cellCenterZ(s.r));
  scene.add(l);
  flickerLights.push({ light: l, base: 0.55 + Math.random() * 0.5, t: Math.random() * 10 });
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 0.5),
    new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x99b8a0, emissiveIntensity: 0 })
  );
  panel.rotation.x = Math.PI / 2;
  panel.position.set(l.position.x, WALL_H - 0.02, l.position.z);
  panel.userData.light = l;
  scene.add(panel);
  flickerLights[flickerLights.length - 1].panel = panel;
}

// Props : caisses et sacs mortuaires collés aux murs
const propMat = new THREE.MeshStandardMaterial({ color: 0x4a3b28, roughness: 0.95 });
const bagMat = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.7 });
let propCount = 0;
for (const s of floorCells) {
  if (s.ch !== '.' || Math.random() > 0.08 || propCount > 26) continue;
  const isBag = Math.random() < 0.4;
  const m = new THREE.Mesh(
    isBag ? new THREE.CapsuleGeometry(0.32, 1.2, 4, 8) : new THREE.BoxGeometry(0.9, 0.9, 0.9),
    isBag ? bagMat : propMat
  );
  m.position.set(cellCenterX(s.c) + (Math.random() - 0.5) * 1.2, isBag ? 0.34 : 0.45, cellCenterZ(s.r) + (Math.random() - 0.5) * 1.2);
  m.rotation.y = Math.random() * Math.PI;
  m.rotation.z = isBag ? Math.PI / 2 : (Math.random() - 0.5) * 0.08;
  m.castShadow = true; m.receiveShadow = true;
  scene.add(m);
  propCount++;
}

// ---------- Items ----------
function glowSprite(color, size) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, color); g.addColorStop(0.4, color.replace('1)', '0.35)')); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true
  }));
  sp.scale.set(size, size, 1);
  return sp;
}

const items = [];
function spawnItems() {
  const candidates = floorCells.filter(s => s.ch === '.' &&
    Math.abs(s.c - spawnCell.c) + Math.abs(s.r - spawnCell.r) > 7);
  const pick = (minGap, taken) => {
    for (let tries = 0; tries < 400; tries++) {
      const s = candidates[Math.floor(Math.random() * candidates.length)];
      if (taken.every(t => Math.abs(t.c - s.c) + Math.abs(t.r - s.r) >= minGap)) return s;
    }
    return candidates[Math.floor(Math.random() * candidates.length)];
  };
  const taken = [];
  for (let i = 0; i < FUSES_NEEDED; i++) {
    const s = pick(4, taken); taken.push(s);
    const g = new THREE.Group();
    const fuse = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.34, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xd08a1e, emissiveIntensity: 1.6, roughness: 0.4 })
    );
    g.add(fuse);
    g.add(glowSprite('rgba(255,170,40,1)', 1.6));
    g.position.set(cellCenterX(s.c) + (Math.random() - 0.5), 0.9, cellCenterZ(s.r) + (Math.random() - 0.5));
    scene.add(g);
    items.push({ mesh: g, kind: 'fuse', taken: false });
  }
  for (let i = 0; i < 4; i++) {
    const s = pick(3, taken); taken.push(s);
    const g = new THREE.Group();
    const bat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 0.26, 10),
      new THREE.MeshStandardMaterial({ color: 0x1c2b1c, emissive: 0x35a04c, emissiveIntensity: 1.1, roughness: 0.5 })
    );
    bat.rotation.z = 0.4;
    g.add(bat);
    g.add(glowSprite('rgba(70,255,120,1)', 1.0));
    g.position.set(cellCenterX(s.c) + (Math.random() - 0.5), 0.35, cellCenterZ(s.r) + (Math.random() - 0.5));
    scene.add(g);
    items.push({ mesh: g, kind: 'battery', taken: false });
  }
}

// ---------- Porte de sortie ----------
let exitDoor, exitSign;
let exitCell = null;
for (const s of floorCells) if (s.ch === 'E') exitCell = s;
function buildExit() {
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x2e2a24, roughness: 0.6, metalness: 0.5 });
  exitDoor = new THREE.Mesh(new THREE.BoxGeometry(CELL * 0.9, WALL_H * 0.85, 0.3), doorMat);
  exitDoor.position.set(cellCenterX(exitCell.c), WALL_H * 0.425, cellCenterZ(exitCell.r) + CELL * 0.35);
  exitDoor.castShadow = true;
  scene.add(exitDoor);
  exitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 0.5),
    new THREE.MeshStandardMaterial({ color: 0x110000, emissive: 0xa41f1f, emissiveIntensity: 1.4 })
  );
  exitSign.position.set(exitDoor.position.x, WALL_H * 0.8, exitDoor.position.z - 0.2);
  exitSign.rotation.y = Math.PI;
  scene.add(exitSign);
}

// ---------- Joueur ----------
let spawnCell = null;
for (const s of floorCells) if (s.ch === 'S') spawnCell = s;
const player = {
  x: cellCenterX(spawnCell.c), z: cellCenterZ(spawnCell.r),
  yaw: Math.PI, pitch: 0,
  walkSpeed: 3.4, sprintSpeed: 6.2, crouchSpeed: 1.5,
  stamina: 1, battery: 1, flashOn: true, crouch: false,
  radius: 0.35, fuses: 0, alive: true, won: false,
};
const EYE_H = 1.68, EYE_CROUCH = 1.0;
let bobT = 0;

function collideMove(px, pz, dx, dz, radius) {
  // déplacement séparé par axe + collision cercle/grille
  const solid = (x, z) => {
    const minC = worldToCellX(x - radius), maxC = worldToCellX(x + radius);
    const minR = worldToCellZ(z - radius), maxR = worldToCellZ(z + radius);
    for (let c = minC; c <= maxC; c++) for (let r = minR; r <= maxR; r++) {
      if (!isSolidCell(c, r)) continue;
      const nx = Math.max(cellCenterX(c) - CELL / 2, Math.min(x, cellCenterX(c) + CELL / 2));
      const nz = Math.max(cellCenterZ(r) - CELL / 2, Math.min(z, cellCenterZ(r) + CELL / 2));
      if ((x - nx) ** 2 + (z - nz) ** 2 < radius * radius) return true;
    }
    return false;
  };
  let nx = px, nz = pz;
  if (!solid(px + dx, pz)) nx = px + dx;
  if (!solid(nx, pz + dz)) nz = pz + dz;
  return { x: nx, z: nz };
}

// Lampe torche
const flashlight = new THREE.SpotLight(0xfff2d0, 26, 26, 0.44, 0.45, 1.6);
flashlight.castShadow = true;
flashlight.shadow.mapSize.set(1024, 1024);
flashlight.shadow.camera.near = 0.2;
flashlight.shadow.camera.far = 28;
flashlight.shadow.bias = -0.004;
camera.add(flashlight);
flashlight.position.set(0.22, -0.18, 0.1);
const flashTarget = new THREE.Object3D();
flashTarget.position.set(0, -0.15, -6);
camera.add(flashTarget);
flashlight.target = flashTarget;

// ---------- Monstre ----------
function buildMonster() {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0x1d1a17, roughness: 0.85 });
  const skinPale = new THREE.MeshStandardMaterial({ color: 0x8f8578, roughness: 0.7 });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.75, 4, 10), skin);
  torso.position.y = 1.45; torso.castShadow = true;
  g.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), skin);
  head.position.y = 2.12; head.scale.set(1, 1.25, 0.9); head.castShadow = true;
  g.add(head);

  const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 8), skinPale);
  jaw.position.set(0, 2.0, -0.14); jaw.rotation.x = Math.PI;
  g.add(jaw);

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff2211, emissiveIntensity: 3.2 });
  const eyeGeo = new THREE.SphereGeometry(0.045, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat); eyeL.position.set(-0.09, 2.16, -0.17);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat); eyeR.position.set(0.09, 2.16, -0.17);
  g.add(eyeL); g.add(eyeR);
  const eyeGlow = glowSprite('rgba(255,40,20,1)', 0.7);
  eyeGlow.position.y = 2.16;
  g.add(eyeGlow);

  function limb(len, r) {
    const pivot = new THREE.Group();
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 3, 8), skin);
    m.position.y = -len / 2 - r;
    m.castShadow = true;
    pivot.add(m);
    return pivot;
  }
  const armL = limb(0.85, 0.09); armL.position.set(-0.42, 1.85, 0);
  const armR = limb(0.85, 0.09); armR.position.set(0.42, 1.85, 0);
  const handL = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 6), skinPale);
  handL.position.y = -1.05; handL.rotation.x = Math.PI; armL.add(handL);
  const handR = handL.clone(); armR.add(handR);
  const legL = limb(0.85, 0.11); legL.position.set(-0.16, 1.0, 0);
  const legR = limb(0.85, 0.11); legR.position.set(0.16, 1.0, 0);
  g.add(armL); g.add(armR); g.add(legL); g.add(legR);

  return { group: g, armL, armR, legL, legR, head, torso, jaw };
}
const mon = buildMonster();
scene.add(mon.group);

const monster = {
  x: 0, z: 0, state: 'patrol', speed: 2.2,
  path: [], pathTimer: 0, phase: 0,
  lastKnown: null, loseTimer: 0, scanTimer: 0,
  stepAcc: 0,
};
function respawnMonster() {
  let best = null, bestD = -1;
  for (let i = 0; i < 200; i++) {
    const s = floorCells[Math.floor(Math.random() * floorCells.length)];
    if (s.ch !== '.') continue;
    const d = Math.abs(s.c - spawnCell.c) + Math.abs(s.r - spawnCell.r);
    if (d > bestD) { bestD = d; best = s; }
  }
  monster.x = cellCenterX(best.c); monster.z = cellCenterZ(best.r);
  monster.state = 'patrol'; monster.path = [];
}

// ---------- Audio procédural ----------
let AC = null, master = null, growlGain = null, growlOsc = null;
let heartbeatAcc = 0, creakTimer = 6;
function initAudio() {
  if (AC) return;
  AC = new (window.AudioContext || window.webkitAudioContext)();
  master = AC.createGain(); master.gain.value = 0.9; master.connect(AC.destination);

  const droneGain = AC.createGain(); droneGain.gain.value = 0.045;
  const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160;
  const o1 = AC.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 47;
  const o2 = AC.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 47.6;
  o1.connect(lp); o2.connect(lp); lp.connect(droneGain); droneGain.connect(master);
  o1.start(); o2.start();

  const nBuf = noiseBuffer(3);
  const wind = AC.createBufferSource(); wind.buffer = nBuf; wind.loop = true;
  const bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 280; bp.Q.value = 0.6;
  const wg = AC.createGain(); wg.gain.value = 0.028;
  wind.connect(bp); bp.connect(wg); wg.connect(master); wind.start();

  growlOsc = AC.createOscillator(); growlOsc.type = 'sawtooth'; growlOsc.frequency.value = 58;
  const lfo = AC.createOscillator(); lfo.frequency.value = 7;
  const lfoG = AC.createGain(); lfoG.gain.value = 14;
  lfo.connect(lfoG); lfoG.connect(growlOsc.frequency);
  const gf = AC.createBiquadFilter(); gf.type = 'lowpass'; gf.frequency.value = 400;
  growlGain = AC.createGain(); growlGain.gain.value = 0;
  growlOsc.connect(gf); gf.connect(growlGain); growlGain.connect(master);
  growlOsc.start(); lfo.start();
}
function noiseBuffer(sec) {
  const b = AC.createBuffer(1, AC.sampleRate * sec, AC.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function playNoise(dur, freq, vol, type = 'lowpass') {
  if (!AC) return;
  const src = AC.createBufferSource(); src.buffer = noiseBuffer(dur);
  const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  const g = AC.createGain();
  g.gain.setValueAtTime(vol, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
  src.connect(f); f.connect(g); g.connect(master);
  src.start();
}
function footstep(vol, pitch = 420) { playNoise(0.09, pitch, vol); }
function monsterStep(vol) {
  playNoise(0.16, 120, vol);
  if (!AC) return;
  const o = AC.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(70, AC.currentTime);
  o.frequency.exponentialRampToValueAtTime(35, AC.currentTime + 0.15);
  const g = AC.createGain();
  g.gain.setValueAtTime(vol, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + 0.18);
  o.connect(g); g.connect(master); o.start(); o.stop(AC.currentTime + 0.2);
}
function heartbeat(vol) {
  if (!AC) return;
  const thump = (t, v) => {
    const o = AC.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(58, AC.currentTime + t);
    o.frequency.exponentialRampToValueAtTime(30, AC.currentTime + t + 0.12);
    const g = AC.createGain();
    g.gain.setValueAtTime(0.0001, AC.currentTime + t);
    g.gain.exponentialRampToValueAtTime(v, AC.currentTime + t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + t + 0.16);
    o.connect(g); g.connect(master);
    o.start(AC.currentTime + t); o.stop(AC.currentTime + t + 0.2);
  };
  thump(0, vol); thump(0.18, vol * 0.7);
}
function pickupSound(good) {
  if (!AC) return;
  const o = AC.createOscillator(); o.type = 'triangle';
  o.frequency.setValueAtTime(good ? 520 : 300, AC.currentTime);
  o.frequency.exponentialRampToValueAtTime(good ? 880 : 220, AC.currentTime + 0.15);
  const g = AC.createGain();
  g.gain.setValueAtTime(0.12, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + 0.3);
  o.connect(g); g.connect(master); o.start(); o.stop(AC.currentTime + 0.32);
}
function scream() {
  if (!AC) return;
  playNoise(1.4, 1400, 0.9, 'highpass');
  const o = AC.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(900, AC.currentTime);
  o.frequency.exponentialRampToValueAtTime(70, AC.currentTime + 1.2);
  const g = AC.createGain();
  g.gain.setValueAtTime(0.5, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + 1.3);
  o.connect(g); g.connect(master); o.start(); o.stop(AC.currentTime + 1.35);
}
function creak() {
  if (!AC) return;
  const o = AC.createOscillator(); o.type = 'sawtooth';
  const f0 = 120 + Math.random() * 300;
  o.frequency.setValueAtTime(f0, AC.currentTime);
  o.frequency.linearRampToValueAtTime(f0 * (0.5 + Math.random()), AC.currentTime + 0.7);
  const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = f0; f.Q.value = 8;
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, AC.currentTime);
  g.gain.linearRampToValueAtTime(0.03, AC.currentTime + 0.2);
  g.gain.linearRampToValueAtTime(0.0001, AC.currentTime + 0.8);
  o.connect(f); f.connect(g); g.connect(master); o.start(); o.stop(AC.currentTime + 0.85);
}

// ---------- Contrôles ----------
const keys = {};
let locked = false;
let running = false;

document.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'KeyF' && running) toggleFlash();
});
document.addEventListener('keyup', e => { keys[e.code] = false; });
renderer.domElement.addEventListener('click', () => { if (running && !locked) lockPointer(); });
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === renderer.domElement;
  if (!locked && running && player.alive && !player.won) showPause();
});
document.addEventListener('mousemove', e => {
  if (!locked) return;
  player.yaw -= e.movementX * 0.0022;
  player.pitch -= e.movementY * 0.0022;
  player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch));
});
function lockPointer() { renderer.domElement.requestPointerLock(); }
function toggleFlash() {
  player.flashOn = !player.flashOn;
  playNoise(0.05, 2000, 0.06, 'highpass');
}

// ---------- HUD ----------
const $ = id => document.getElementById(id);
const toastEl = $('toast');
let toastTimer = null;
function toast(msg, dur = 2600) {
  toastEl.textContent = msg;
  toastEl.style.opacity = 1;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.style.opacity = 0; }, dur);
}
function updateHUD() {
  $('battery-fill').style.width = (player.battery * 100).toFixed(0) + '%';
  $('battery-fill').style.background = player.battery < 0.25 ? '#a41f1f' : '#c9a83c';
  $('stamina-fill').style.width = (player.stamina * 100).toFixed(0) + '%';
  $('fuses').textContent = `FUSIBLES ${player.fuses} / ${FUSES_NEEDED}`;
}

// ---------- Menus ----------
function show(id) { $(id).classList.remove('hidden'); }
function hide(id) { $(id).classList.add('hidden'); }
function showPause() { show('pause-screen'); }
$('start-btn').addEventListener('click', startGame);
$('resume-btn').addEventListener('click', () => { hide('pause-screen'); lockPointer(); });
$('retry-btn').addEventListener('click', () => location.reload());
$('again-btn').addEventListener('click', () => location.reload());

function startGame() {
  hide('menu');
  initAudio();
  spawnItems();
  buildExit();
  respawnMonster();
  running = true;
  lockPointer();
  toast('Trouve 4 fusibles. Ne cours pas inutilement...', 4000);
}

// ---------- État de partie ----------
let scareTimer = 0;
function die() {
  player.alive = false;
  scream();
  $('bloodflash').style.opacity = 1;
  document.exitPointerLock();
  scareTimer = 1.2;
}
function afterDeath() {
  $('bloodflash').style.opacity = 0;
  running = false;
  show('death-screen');
}
function win() {
  player.won = true;
  running = false;
  document.exitPointerLock();
  if (AC) {
    const o = AC.createOscillator(); o.type = 'triangle'; o.frequency.value = 220;
    const g = AC.createGain(); g.gain.value = 0.08;
    o.connect(g); g.connect(master); o.start(); o.stop(AC.currentTime + 0.6);
  }
  show('win-screen');
}

// ---------- IA du monstre ----------
function monsterCanSeePlayer() {
  const dx = player.x - monster.x, dz = player.z - monster.z;
  const dist = Math.hypot(dx, dz);
  const range = (player.flashOn ? 24 : 11) * (player.crouch ? 0.7 : 1);
  if (dist > range) return false;
  if (dist < 2.5) return true;
  return lineOfSight(monster.x, monster.z, player.x, player.z);
}

function updateMonster(dt) {
  const dx = player.x - monster.x, dz = player.z - monster.z;
  const dist = Math.hypot(dx, dz);

  // ouïe : course > marche > accroupi
  let noiseRadius = 0;
  const moving = keys['KeyW'] || keys['KeyA'] || keys['KeyS'] || keys['KeyD'];
  if (moving) {
    if (keys['ShiftLeft'] || keys['ShiftRight']) noiseRadius = 13;
    else if (player.crouch) noiseRadius = 2.5;
    else noiseRadius = 7;
  }
  const sees = monsterCanSeePlayer();

  if (sees) {
    if (monster.state !== 'chase') {
      monster.state = 'chase';
      playNoise(0.5, 200, 0.25);
      toast('IL T\'A VU — COURS !', 1600);
    }
    monster.lastKnown = { x: player.x, z: player.z };
    monster.loseTimer = 0;
  } else if (monster.state === 'chase') {
    monster.loseTimer += dt;
    if (noiseRadius > 0 && dist < noiseRadius) {
      monster.lastKnown = { x: player.x, z: player.z };
      monster.loseTimer = 3;
    }
    if (monster.loseTimer > 5) { monster.state = 'search'; monster.path = []; monster.scanTimer = 4; }
  } else if (monster.state === 'search') {
    monster.scanTimer -= dt;
    if (monster.scanTimer <= 0) monster.state = 'patrol';
  } else {
    if (noiseRadius > 0 && dist < noiseRadius) {
      monster.state = 'search';
      monster.lastKnown = { x: player.x, z: player.z };
      monster.scanTimer = 4;
      monster.path = [];
    }
  }

  // objectif de déplacement
  let target = null, speed = monster.speed;
  if (monster.state === 'chase') {
    speed = 4.7;
    target = { c: worldToCellX(player.x), r: worldToCellZ(player.z) };
  } else if (monster.state === 'search' && monster.lastKnown) {
    speed = 3.2;
    target = { c: worldToCellX(monster.lastKnown.x), r: worldToCellZ(monster.lastKnown.z) };
  } else {
    if (!monster.path || monster.path.length === 0) {
      const s = floorCells[Math.floor(Math.random() * floorCells.length)];
      target = { c: s.c, r: s.r };
    }
  }

  // (re)calcul du chemin
  monster.pathTimer -= dt;
  if (target && (monster.pathTimer <= 0 || monster.path.length === 0)) {
    const p = bfsPath(worldToCellX(monster.x), worldToCellZ(monster.z), target.c, target.r);
    if (p) monster.path = p;
    monster.pathTimer = monster.state === 'chase' ? 0.4 : 1.5;
  }

  // suivi de chemin
  let mvx = 0, mvz = 0;
  if (monster.path.length > 0) {
    const wp = monster.path[0];
    const wdx = wp.x - monster.x, wdz = wp.z - monster.z;
    const wd = Math.hypot(wdx, wdz);
    if (wd < 0.35) monster.path.shift();
    else { mvx = wdx / wd; mvz = wdz / wd; }
  } else if (monster.state === 'chase' && dist > 0.001) {
    mvx = dx / dist; mvz = dz / dist;
  }
  monster.x += mvx * speed * dt;
  monster.z += mvz * speed * dt;

  // orientation + animation
  if (mvx || mvz) {
    const targetRot = Math.atan2(mvx, mvz);
    let d = targetRot - mon.group.rotation.y;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    mon.group.rotation.y += d * Math.min(1, dt * 8);
  }
  const spd = Math.hypot(mvx, mvz) * speed;
  monster.phase += spd * dt * 2.4;
  const amp = Math.min(1, spd / 3.5) * 0.75;
  const s = Math.sin(monster.phase), c = Math.cos(monster.phase);
  mon.legL.rotation.x = s * amp;
  mon.legR.rotation.x = -s * amp;
  mon.armL.rotation.x = -s * amp * 0.8 + (monster.state === 'chase' ? -0.9 : 0.1);
  mon.armR.rotation.x = s * amp * 0.8 + (monster.state === 'chase' ? -0.9 : 0.1);
  mon.armL.rotation.z = 0.12 + Math.abs(c) * 0.06;
  mon.armR.rotation.z = -0.12 - Math.abs(c) * 0.06;
  mon.torso.rotation.y = c * 0.08 * Math.min(1, spd);
  mon.head.rotation.y = Math.sin(monster.phase * 0.5) * 0.15;
  mon.head.rotation.x = monster.state === 'chase' ? 0.25 : Math.sin(monster.phase * 0.3) * 0.1;
  mon.group.position.y = Math.abs(c) * 0.05 * Math.min(1, spd);
  mon.group.position.x = monster.x;
  mon.group.position.z = monster.z;

  // bruits de pas audibles
  monster.stepAcc += spd * dt;
  if (monster.stepAcc > 1.1) {
    monster.stepAcc = 0;
    const v = Math.max(0, 0.5 - dist * 0.02);
    if (v > 0.01) monsterStep(v);
  }

  // grognement
  if (growlGain) {
    const targetGain = monster.state === 'chase' ? Math.max(0.05, 0.28 - dist * 0.012)
      : monster.state === 'search' ? 0.05 : 0.015;
    growlGain.gain.value += (targetGain - growlGain.gain.value) * Math.min(1, dt * 3);
  }

  // capture
  if (dist < 1.15 && player.alive && scareTimer <= 0) die();
  return dist;
}

// ---------- Boucle principale ----------
const clock = new THREE.Clock();
let msgCooldown = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  // néons qui clignotent
  const t = clock.elapsedTime;
  for (const f of flickerLights) {
    const flick = (Math.sin(t * 13 + f.t) > 0.92 || Math.sin(t * 47 + f.t * 3) > 0.97) ? 0.1 : 1;
    const v = f.base * flick;
    f.light.intensity = v;
    if (f.panel) f.panel.material.emissiveIntensity = v * 1.6;
  }

  if (running && player.alive && !player.won) {
    // déplacement
    let fx = 0, fz = 0;
    if (keys['KeyW']) fz -= 1;
    if (keys['KeyS']) fz += 1;
    if (keys['KeyA']) fx -= 1;
    if (keys['KeyD']) fx += 1;
    player.crouch = !!keys['KeyC'];
    const wantSprint = (keys['ShiftLeft'] || keys['ShiftRight']) && fz < 0 && !player.crouch;
    const sprinting = wantSprint && player.stamina > 0.02;
    const speed = player.crouch ? player.crouchSpeed : (sprinting ? player.sprintSpeed : player.walkSpeed);

    if (fx || fz) {
      const len = Math.hypot(fx, fz);
      fx /= len; fz /= len;
      const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
      const dx = (fx * cos - fz * sin) * speed * dt;
      const dz = (fx * sin + fz * cos) * speed * dt;
      const np = collideMove(player.x, player.z, dx, dz, player.radius);
      player.x = np.x; player.z = np.z;

      bobT += speed * dt * 1.6;
      player.stepAcc = (player.stepAcc || 0) + speed * dt;
      if (player.stepAcc > (sprinting ? 1.6 : 1.9)) {
        player.stepAcc = 0;
        footstep(player.crouch ? 0.03 : sprinting ? 0.12 : 0.06, sprinting ? 300 : 420);
      }
    }
    if (sprinting) player.stamina = Math.max(0, player.stamina - dt * 0.22);
    else player.stamina = Math.min(1, player.stamina + dt * 0.14);

    // caméra
    const eye = player.crouch ? EYE_CROUCH : EYE_H;
    camera.position.set(player.x, eye + Math.sin(bobT * 2) * 0.035, player.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = player.yaw;
    camera.rotation.x = player.pitch;

    // batterie
    if (player.flashOn) {
      player.battery = Math.max(0, player.battery - dt * 0.012);
      if (player.battery <= 0) { player.flashOn = false; toast('Lampe à plat... Trouve une pile.', 3000); }
    }
    flashlight.intensity = player.flashOn ? 26 * (0.55 + player.battery * 0.45) * (Math.sin(t * 60) > 0.995 ? 0.3 : 1) : 0;

    // items
    for (const it of items) {
      if (it.taken) continue;
      it.mesh.rotation.y += dt * 1.5;
      it.mesh.position.y += Math.sin(t * 2 + it.mesh.position.x) * 0.0015;
      const d = Math.hypot(it.mesh.position.x - player.x, it.mesh.position.z - player.z);
      if (d < 1.2) {
        it.taken = true;
        scene.remove(it.mesh);
        if (it.kind === 'fuse') {
          player.fuses++;
          pickupSound(true);
          toast(player.fuses >= FUSES_NEEDED
            ? 'Dernier fusible ! La porte de sortie est ouverte.'
            : `Fusible récupéré (${player.fuses}/${FUSES_NEEDED})`);
        } else {
          player.battery = Math.min(1, player.battery + 0.4);
          pickupSound(false);
          toast('Pile récupérée (+40%)');
        }
      }
    }

    // monstre
    const mDist = updateMonster(dt);

    // battement de coeur
    if (mDist < 14) {
      heartbeatAcc += dt;
      const interval = 0.35 + (mDist / 14) * 0.85;
      if (heartbeatAcc > interval) {
        heartbeatAcc = 0;
        heartbeat(Math.max(0.05, 0.35 - mDist * 0.02));
      }
    }

    // grincements ambiants
    creakTimer -= dt;
    if (creakTimer <= 0) { creak(); creakTimer = 6 + Math.random() * 14; }

    // sortie
    const dExit = Math.hypot(cellCenterX(exitCell.c) - player.x, cellCenterZ(exitCell.r) - player.z);
    if (exitSign) exitSign.material.emissive.set(player.fuses >= FUSES_NEEDED ? 0x35c04c : 0xa41f1f);
    if (dExit < 2.2 && msgCooldown <= 0) {
      if (player.fuses >= FUSES_NEEDED) {
        if (exitDoor.position.z > cellCenterZ(exitCell.r) + CELL * 0.1) {
          exitDoor.position.z -= dt * 1.2;
        } else if (dExit < 1.2) win();
      } else {
        toast(`Porte verrouillée — ${FUSES_NEEDED - player.fuses} fusible(s) manquant(s)`);
        msgCooldown = 3;
      }
    }
    msgCooldown -= dt;

    updateHUD();
  }

  // séquence de mort (jumpscare)
  if (scareTimer > 0) {
    scareTimer -= dt;
    mon.group.position.x = player.x - Math.sin(player.yaw) * 0.9;
    mon.group.position.z = player.z - Math.cos(player.yaw) * 0.9;
    mon.group.rotation.y = player.yaw + Math.PI;
    mon.head.position.y = 1.35;
    mon.jaw.position.y = 1.12;
    mon.jaw.rotation.x = Math.PI - 0.9;
    mon.armL.rotation.x = -1.4; mon.armR.rotation.x = -1.4;
    camera.position.x += (Math.random() - 0.5) * 0.05;
    camera.position.y += (Math.random() - 0.5) * 0.05;
    camera.lookAt(mon.group.position.x, 1.5, mon.group.position.z);
    if (scareTimer <= 0) afterDeath();
  }

  renderer.render(scene, camera);
}

// état initial de la caméra (menu)
camera.position.set(cellCenterX(spawnCell.c), EYE_H, cellCenterZ(spawnCell.r));
flashlight.intensity = 0;
animate();
