let THREE;
const __EMB = (typeof window !== 'undefined' && window.__EMBED__) || {};
try {
  THREE = await import('three');
} catch (e0) {
  try {
    THREE = await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js');
  } catch (e1) {
    try {
      THREE = await import('https://unpkg.com/three@0.160.0/build/three.module.js');
    } catch (e2) {
      THREE = await import('https://esm.sh/three@0.160.0');
    }
  }
}

/* ============================================================
   ASILE — Nuit 13 · v2
   Deux niveaux (Nuit 13 / Les Cuves), pistolet 3D, deux monstres,
   débris, sauvegarde localStorage, mode difficile, mobile + desktop
   ============================================================ */

// ---------- Cartes ----------
// '#' mur · '.' sol · 'S' spawn · 'E' sortie · 'V' vanne
const MAPS = [
  {
    name: "NUIT 13",
    fog: 0.085, hemi: 0.14,
    map: [
      "#####################",
      "#S....#...#.........#",
      "#.#.#.#.#.....###.#.#",
      "#.......#.......#...#",
      "#...#####.###.#.....#",
      "#.#...........#...#.#",
      "#.#.#.#.#####.#.#.#.#",
      "#.#...#...........#.#",
      "#.#.#.#.#.#.#######.#",
      "#.#...............#.#",
      "#...###.#....####.#.#",
      "#.#.#...#.......#...#",
      "#.###.###.#.###.#.###",
      "#.....#...#.....#...#",
      "#.#..##.#.####..###.#",
      "#.......#..........E#",
      "#####################",
    ],
  },
  {
    name: "LES CUVES",
    fog: 0.115, hemi: 0.09,
    map: [
      "#####################",
      "#S..........#.......#",
      "#.#######...#...#.#.#",
      "#....V....#.....#...#",
      "#.#.###.###..##.#...#",
      "#.#.#...#.....#.....#",
      "#.###.###.#.#.#.#.#.#",
      "#.....#.#.......#.#V#",
      "#.#.###.#...#...#...#",
      "#.#.........#...#...#",
      "#.#.#####.####..#.#.#",
      "#.#.............#...#",
      "#.#.#.#.#.#########.#",
      "#..V....#..........E#",
      "#####################",
    ],
  },
];

// grilles mutables (les salles verrouillees v13 scellent des cellules en murs)
for (const L of MAPS) if (typeof L.map[0] === 'string') L.map = L.map.map(r => r.split(''));

const CELL = 3, WALL_H = 3.4;
const FUSES_NEEDED = 4, VALVES_NEEDED = 3;

// ---------- Détection mobile ----------
const isTouch = ('ontouchstart' in window) || (window.matchMedia && matchMedia('(pointer:coarse)').matches);
if (isTouch) document.body.classList.add('touch');

// ---------- Sauvegarde ----------
const SAVE_KEY = 'asile13_save_v1';
let save = { notes: [], unlocked2: false, wins: 0, hard: false };
try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && typeof s === 'object') save = { ...save, ...s }; } catch (e) {}
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }

// ---------- État niveau ----------
let levelIdx = 0;
let ROWS = 0, COLS = 0;
let floorCells = [];
let levelGroup = null;
let realPropsGroup = null; // props GLB réalistes (rechargeable quand les modèles finissent de charger)
let spawnCell = null, exitCell = null, valveCells = [];
const items = [];
const valves = [];
const wardrobes = [];
const barricades = [];
const crawlCells = [];
const monsters = [];
const notesFound = save.notes.filter(i => i >= 0 && i < 8);
const isHard = () => save.hard;

function cellAt(c, r) { return (r < 0 || r >= ROWS || c < 0 || c >= COLS) ? '#' : MAPS[levelIdx].map[r][c]; }
function isSolidCell(c, r) { return cellAt(c, r) === '#'; }
function worldToCellX(x) { return Math.floor(x / CELL); }
function worldToCellZ(z) { return Math.floor(z / CELL); }
function cellCenterX(c) { return (c + 0.5) * CELL; }
function cellCenterZ(r) { return (r + 0.5) * CELL; }

function lineOfSight(x1, z1, x2, z2) {
  let c = worldToCellX(x1), r = worldToCellZ(z1);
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

function bfsPath(fromC, fromR, toC, toR, allowCrawl = false) {
  if (isSolidCell(toC, toR) || isBarricadeCell(toC, toR) || (!allowCrawl && isCrawlCell(toC, toR)) || isSolidCell(fromC, fromR) || isLockedRoomCell(toC, toR) || isSafeCell(toC, toR)) return null;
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
      if (isSolidCell(nc, nr) || isBarricadeCell(nc, nr) || (!allowCrawl && isCrawlCell(nc, nr)) || isLockedRoomCell(nc, nr) || isSafeCell(nc, nr) || prev.has(nk)) continue;
      prev.set(nk, k);
      q.push([nc, nr]);
    }
  }
  return null;
}

// ---------- Rendu global ----------
const renderer = new THREE.WebGLRenderer({ antialias: !isTouch });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isTouch ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.FogExp2(0x010102, MAPS[0].fog);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 120);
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
  tx.colorSpace = THREE.SRGBColorSpace; // sans ça, les couleurs sont interprétées linéaires -> rendu délavé
  try { tx.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); } catch (e) {}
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

function brickPatch(ctx, x, y, pw, ph, base) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, pw, ph); ctx.clip();
  ctx.fillStyle = base; ctx.fillRect(x, y, pw, ph);
  const bh = 9, bw = 22;
  ctx.strokeStyle = 'rgba(24,18,14,0.85)'; ctx.lineWidth = 1.4;
  for (let ry = y, row = 0; ry < y + ph; ry += bh, row++) {
    ctx.beginPath(); ctx.moveTo(x, ry); ctx.lineTo(x + pw, ry); ctx.stroke();
    for (let bx = x + (row % 2 ? bw / 2 : 0); bx < x + pw; bx += bw) {
      ctx.beginPath(); ctx.moveTo(bx, ry); ctx.lineTo(bx, Math.min(ry + bh, y + ph)); ctx.stroke();
      const t = 60 + Math.random() * 45;
      ctx.fillStyle = `rgba(${t + 55},${t + 18},${t + 5},${0.25 + Math.random() * 0.3})`;
      ctx.fillRect(bx + 1, ry + 1, bw - 2, Math.min(bh, y + ph - ry) - 2);
    }
  }
  ctx.restore();
}
function cracks(ctx, w, h, n, color, lw) {
  ctx.strokeStyle = color; ctx.lineWidth = lw || 1.2;
  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    let x = Math.random() * w, y = Math.random() * h;
    ctx.moveTo(x, y);
    const segs = 4 + Math.floor(Math.random() * 7);
    let dir = Math.random() * Math.PI * 2;
    for (let s = 0; s < segs; s++) {
      dir += (Math.random() - 0.5) * 1.2;
      x += Math.cos(dir) * (6 + Math.random() * 16);
      y += Math.sin(dir) * (6 + Math.random() * 16);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}
const wallTex = makeCanvas(512, 512, (ctx, w, h) => {
  ctx.fillStyle = '#6a655c'; ctx.fillRect(0, 0, w, h);
  noiseOver(ctx, w, h, 9000, 0.22);
  stains(ctx, w, h, 18, 'rgba(28,22,14,0.4)');
  stains(ctx, w, h, 8, 'rgba(70,58,40,0.3)');
  for (let i = 0; i < 5; i++) brickPatch(ctx, Math.random() * (w - 120), h * 0.35 + Math.random() * h * 0.4, 60 + Math.random() * 90, 30 + Math.random() * 60, '#4a3a2e');
  for (let i = 0; i < 9; i++) {
    const x = Math.random() * w;
    const grd = ctx.createLinearGradient(x, 0, x, h);
    grd.addColorStop(0, 'rgba(22,18,12,0.5)');
    grd.addColorStop(1, 'rgba(22,18,12,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(x, 0, 3 + Math.random() * 9, h * (0.35 + Math.random() * 0.5));
  }
  cracks(ctx, w, h, 12, 'rgba(26,23,19,0.75)');
  cracks(ctx, w, h, 6, 'rgba(15,13,10,0.9)', 2);
  for (let i = 0; i < 7; i++) { // moisissures
    const x = Math.random() * w, y = h * 0.2 + Math.random() * h * 0.5, rr = 18 + Math.random() * 46;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
    g.addColorStop(0, 'rgba(52,66,38,0.4)'); g.addColorStop(1, 'rgba(52,66,38,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rr, 0, 7); ctx.fill();
  }
  for (let i = 0; i < 6; i++) { // coulures de rouille
    const x = Math.random() * w, y0 = Math.random() * h * 0.3, len = h * (0.2 + Math.random() * 0.4);
    const g = ctx.createLinearGradient(x, y0, x, y0 + len);
    g.addColorStop(0, 'rgba(96,58,26,0.35)'); g.addColorStop(1, 'rgba(96,58,26,0)');
    ctx.fillStyle = g; ctx.fillRect(x, y0, 2 + Math.random() * 5, len);
  }
  ctx.fillStyle = 'rgba(52,48,42,0.95)'; ctx.fillRect(0, h * 0.78, w, h * 0.22);
  ctx.fillStyle = 'rgba(30,27,23,0.8)'; ctx.fillRect(0, h * 0.78, w, 4);
  ctx.strokeStyle = 'rgba(22,20,17,0.9)'; ctx.lineWidth = 1.5;
  for (let x = 0; x <= w; x += 64) { ctx.beginPath(); ctx.moveTo(x, h * 0.78); ctx.lineTo(x, h); ctx.stroke(); }
  noiseOver(ctx, w, h, 4000, 0.18);
});
const wallBump = makeCanvas(512, 512, (ctx, w, h) => {
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, w, h);
  noiseOver(ctx, w, h, 12000, 0.5);
  cracks(ctx, w, h, 16, 'rgba(20,20,20,0.9)');
  for (let i = 0; i < 5; i++) brickPatch(ctx, Math.random() * (w - 120), h * 0.35 + Math.random() * h * 0.4, 60 + Math.random() * 90, 30 + Math.random() * 60, '#606060');
  ctx.fillStyle = '#3a3a3a'; ctx.fillRect(0, h * 0.78, w, h * 0.22);
});
wallBump.colorSpace = THREE.NoColorSpace;

const floorTex = makeCanvas(512, 512, (ctx, w, h) => {
  ctx.fillStyle = '#3d3a34'; ctx.fillRect(0, 0, w, h);
  noiseOver(ctx, w, h, 14000, 0.3);
  stains(ctx, w, h, 34, 'rgba(12,10,8,0.5)');
  stains(ctx, w, h, 7, 'rgba(70,10,10,0.4)');
  stains(ctx, w, h, 5, 'rgba(20,30,16,0.3)');
  const T = 128; // dalles avec variations de teinte
  for (let gy = 0; gy < h; gy += T) for (let gx = 0; gx < w; gx += T) {
    ctx.fillStyle = `rgba(${Math.random() > 0.5 ? '255,250,235' : '10,10,8'},${0.03 + Math.random() * 0.05})`;
    ctx.fillRect(gx, gy, T, T);
  }
  ctx.strokeStyle = 'rgba(20,19,17,1)'; ctx.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath(); ctx.moveTo(i * w / 4, 0); ctx.lineTo(i * w / 4, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * h / 4); ctx.lineTo(w, i * h / 4); ctx.stroke();
  }
  cracks(ctx, w, h, 9, 'rgba(16,14,12,0.8)');
  for (let i = 0; i < 26; i++) { // éclats / graviers
    ctx.fillStyle = `rgba(${20 + Math.random() * 30},${18 + Math.random() * 26},${14 + Math.random() * 20},0.5)`;
    ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 4, 0, 7); ctx.fill();
  }
  noiseOver(ctx, w, h, 5000, 0.15);
});
const floorBump = makeCanvas(512, 512, (ctx, w, h) => {
  ctx.fillStyle = '#7a7a7a'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#2c2c2c'; ctx.lineWidth = 5;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath(); ctx.moveTo(i * w / 4, 0); ctx.lineTo(i * w / 4, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * h / 4); ctx.lineTo(w, i * h / 4); ctx.stroke();
  }
  cracks(ctx, w, h, 10, 'rgba(40,40,40,0.9)');
  noiseOver(ctx, w, h, 9000, 0.4);
});
floorBump.colorSpace = THREE.NoColorSpace;

const ceilTex = makeCanvas(256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#26251f'; ctx.fillRect(0, 0, w, h);
  noiseOver(ctx, w, h, 5000, 0.2);
  stains(ctx, w, h, 16, 'rgba(10,8,6,0.5)');
  stains(ctx, w, h, 4, 'rgba(70,52,20,0.25)');
  ctx.strokeStyle = 'rgba(14,13,10,0.9)'; ctx.lineWidth = 2;
  for (let i = 0; i <= 2; i++) { // dalles de faux plafond
    ctx.beginPath(); ctx.moveTo(i * w / 2, 0); ctx.lineTo(i * w / 2, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * h / 2); ctx.lineTo(w, i * h / 2); ctx.stroke();
  }
  for (let i = 0; i < 4; i++) { // auréoles d'humidité
    const x = Math.random() * w, y = Math.random() * h;
    for (let rr = 26; rr > 4; rr -= 6) {
      ctx.strokeStyle = `rgba(58,48,30,${0.10 + Math.random() * 0.08})`;
      ctx.beginPath(); ctx.arc(x, y, rr, 0, 7); ctx.stroke();
    }
  }
});

const paperTex = makeCanvas(64, 64, (ctx, w, h) => {
  ctx.fillStyle = '#cfc9b8'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(60,55,45,0.7)'; ctx.lineWidth = 1;
  for (let y = 10; y < h - 6; y += 6) {
    ctx.beginPath(); ctx.moveTo(8, y);
    ctx.lineTo(8 + Math.random() * (w - 22), y); ctx.stroke();
  }
  stains(ctx, w, h, 4, 'rgba(90,70,40,0.4)');
});

const labelTex = makeCanvas(64, 64, (ctx, w, h) => {
  ctx.fillStyle = '#1d3a20'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#c9c4b0'; ctx.font = 'bold 11px monospace';
  ctx.fillText('ÉCLAIR', 8, 26);
  ctx.fillText('R6', 20, 42);
  ctx.strokeStyle = 'rgba(200,190,150,0.8)';
  ctx.strokeRect(6, 14, w - 12, 34);
});

const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, bumpMap: wallBump, bumpScale: 0.85, roughness: 0.96, metalness: 0.02 });
const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, bumpMap: floorBump, bumpScale: 0.5, roughness: 0.9 });
const ZONE_TINTS = [0xffffff, 0xb9c4bd, 0xc9bfae, 0xb3aca6];
const ZONE_NAMES = ['QUARTIER DES CELLULES', 'DOUCHES', 'INFIRMERIE', 'MORGUE'];
function zoneOf(c, r) { return (c < COLS / 2 ? 0 : 1) + (r < ROWS / 2 ? 0 : 2); }
function zoneWallMat(zone, v) {
  const m = wallMat.clone();
  m.color = new THREE.Color(ZONE_TINTS[zone]);
  m.bumpScale = 0.7 + v * 0.35;
  return m;
}
function zoneFloorMat(zone) {
  const m = floorMat.clone();
  m.color = new THREE.Color(ZONE_TINTS[zone]);
  m.roughness = zone === 1 ? 0.55 : 0.9;
  return m;
}
const ceilMat = new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 1 });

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

// ============================================================
//  CONSTRUCTION DES NIVEAUX
// ============================================================
let hemiLight = null;
const flickerLights = [];

function clearLevel() {
  if (levelGroup) {
    levelGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    scene.remove(levelGroup);
  }
  levelGroup = new THREE.Group();
  scene.add(levelGroup);
  floorCells = [];
  items.length = 0;
  valves.length = 0;
  wardrobes.length = 0;
  barricades.length = 0;
  crawlCells.length = 0;
  hangLamps.length = 0;
  shotgunCrate = null;
  lockedDoors.length = 0;
  lockedRoomCells.clear();
  safeZoneCells.clear();
  for (const m of monsters) scene.remove(m.model.group);
  monsters.length = 0;
}

function buildLevel(idx) {
  levelIdx = idx;
  const L = MAPS[levelIdx];
  ROWS = L.map.length; COLS = L.map[0].length;
  clearLevel();
  realPropsGroup = new THREE.Group();
  levelGroup.add(realPropsGroup);
  valveCells = [];

  sealLockedRooms();

  scene.fog.density = L.fog;
  if (!hemiLight) { hemiLight = new THREE.HemisphereLight(0x2a2f38, 0x0a0a0c, L.hemi); scene.add(hemiLight); }
  else hemiLight.intensity = L.hemi;

  // murs / sol / plafond — 4 zones thématiques avec 3 variantes de teinte chacune
  const wallGeo = new THREE.BoxGeometry(CELL, WALL_H, CELL);
  const wallMatsZ = [];
  for (let z = 0; z < 4; z++) wallMatsZ.push([0, 1, 2].map(v => zoneWallMat(z, v)));
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const ch = L.map[r][c];
      if (ch === '#') {
        const m = new THREE.Mesh(wallGeo, wallMatsZ[zoneOf(c, r)][(c * 7 + r * 13) % 3]);
        m.position.set(cellCenterX(c), WALL_H / 2, cellCenterZ(r));
        m.castShadow = true; m.receiveShadow = true;
        levelGroup.add(m);
      } else {
        floorCells.push({ c, r, ch });
        if (ch === 'S') spawnCell = { c, r };
        if (ch === 'E') exitCell = { c, r };
        if (ch === 'V') valveCells.push({ c, r });
      }
    }
  }
  floorTex.repeat.set(COLS / 2, ROWS / 2); floorBump.repeat.set(COLS / 2, ROWS / 2); ceilTex.repeat.set(COLS, ROWS);
  for (let z = 0; z < 4; z++) {
    const fx = (z % 2 === 0 ? 0.25 : 0.75) * COLS * CELL;
    const fz = (z < 2 ? 0.25 : 0.75) * ROWS * CELL;
    const fm = new THREE.Mesh(new THREE.PlaneGeometry(COLS * CELL / 2, ROWS * CELL / 2), zoneFloorMat(z));
    fm.rotation.x = -Math.PI / 2;
    fm.position.set(fx, 0, fz);
    fm.receiveShadow = true;
    levelGroup.add(fm);
  }
  const ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(COLS * CELL, ROWS * CELL), ceilMat);
  ceilMesh.rotation.x = Math.PI / 2;
  ceilMesh.position.set(COLS * CELL / 2, WALL_H, ROWS * CELL / 2);
  levelGroup.add(ceilMesh);

  // néons
  const lampSpots = floorCells.filter(() => Math.random() < 0.10).slice(0, isTouch ? 7 : 12);
  flickerLights.length = 0;
  for (const s of lampSpots) {
    const l = new THREE.PointLight(0xbfd4c2, 0.0, 9, 2);
    l.position.set(cellCenterX(s.c), WALL_H - 0.25, cellCenterZ(s.r));
    levelGroup.add(l);
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 0.5),
      new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x99b8a0, emissiveIntensity: 0 })
    );
    panel.rotation.x = Math.PI / 2;
    panel.position.set(l.position.x, WALL_H - 0.02, l.position.z);
    levelGroup.add(panel);
    flickerLights.push({ light: l, panel, base: 0.55 + Math.random() * 0.5, t: Math.random() * 10 });
  }

  buildProps();
  buildHangingLamps();
  buildWardrobes();
  buildBarricades();
  buildCrawlPasses();
  buildLockedDoorMeshes();
  buildPuddles();
  buildShotgunCrate();
  buildRealisticProps();
  buildDebris();
  buildDust();
  spawnLevelItems();
  spawnKeysAndLoot();
  // v15 : zones sûres — salles (PERMANENT même déverrouillées) + rayon 2 autour du départ
  safeZoneCells.clear();
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (isLockedRoomCell(c, r)) safeZoneCells.add(lrKey(c, r));
  if (spawnCell) {
    for (let dc = -2; dc <= 2; dc++) for (let dr = -2; dr <= 2; dr++) {
      if (Math.abs(dc) + Math.abs(dr) > 2) continue;
      const c = spawnCell.c + dc, r = spawnCell.r + dr;
      if (c >= 0 && r >= 0 && c < COLS && r < ROWS && !isSolidCell(c, r)) safeZoneCells.add(lrKey(c, r));
    }
  }
  buildSafeZoneLights();
  buildAtmosProps();
  if (levelIdx === 0) buildExitDoor(); else buildDrain();
}

// ---- textures de surface pour les meubles (grunge métal / bois sale) ----
let _metalTex = null, _woodTex = null;
function grungeTex(base, dark, kind) {
  return makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
    noiseOver(ctx, w, h, 2600, 0.28);
    stains(ctx, w, h, 16, dark);
    if (kind === 'metal') {
      // rayures + coulures de rouille
      for (let i = 0; i < 26; i++) {
        ctx.strokeStyle = `rgba(20,18,16,${0.10 + Math.random() * 0.2})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        const x0 = Math.random() * w, y0 = Math.random() * h;
        ctx.moveTo(x0, y0); ctx.lineTo(x0 + (Math.random() - 0.5) * 60, y0 + (Math.random() - 0.5) * 14);
        ctx.stroke();
      }
      for (let i = 0; i < 8; i++) {
        const x = Math.random() * w;
        const g = ctx.createLinearGradient(x, 0, x, h * 0.5);
        g.addColorStop(0, 'rgba(96,54,26,0.35)'); g.addColorStop(1, 'rgba(96,54,26,0)');
        ctx.fillStyle = g; ctx.fillRect(x, Math.random() * h * 0.4, 2 + Math.random() * 4, h * 0.5);
      }
    } else {
      // veines de bois
      for (let i = 0; i < 34; i++) {
        ctx.strokeStyle = `rgba(22,14,8,${0.12 + Math.random() * 0.22})`;
        ctx.lineWidth = 1 + Math.random() * 1.6;
        ctx.beginPath();
        const y0 = Math.random() * h;
        ctx.moveTo(0, y0);
        ctx.bezierCurveTo(w * 0.3, y0 + (Math.random() - 0.5) * 18, w * 0.7, y0 + (Math.random() - 0.5) * 18, w, y0 + (Math.random() - 0.5) * 10);
        ctx.stroke();
      }
    }
  });
}

// ---- props (meubles lourds) ----
function buildProps() {
  if (!_metalTex) { _metalTex = grungeTex('#3a3f42', 'rgba(24,20,16,0.55)', 'metal'); _metalTex.repeat.set(1.5, 1.5); }
  if (!_woodTex) { _woodTex = grungeTex('#4a3b28', 'rgba(30,20,10,0.5)', 'wood'); _woodTex.repeat.set(1.2, 1.2); }
  const propMat = new THREE.MeshStandardMaterial({ color: 0x8a7358, roughness: 0.92, map: _woodTex, bumpMap: _woodTex, bumpScale: 0.6 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x8f979c, roughness: 0.55, metalness: 0.65, map: _metalTex, bumpMap: _metalTex, bumpScale: 0.5 });
  const bagMat = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.7 });
  let n = 0;
  for (const s of floorCells) {
    if (s.ch !== '.' || Math.random() > 0.10 || n > 30) continue;
    n++;
    const cx = cellCenterX(s.c), cz = cellCenterZ(s.r);
    const kind = Math.random();
    if (kind < 0.3) { // armoire renversée
      const cab = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.8, 0.9), metalMat);
      cab.position.set(cx + (Math.random() - 0.5) * 1.4, 0.32, cz + (Math.random() - 0.5) * 1.4);
      cab.rotation.set(Math.PI / 2, Math.random() * Math.PI, (Math.random() - 0.5) * 0.2);
      cab.castShadow = true; cab.receiveShadow = true;
      levelGroup.add(cab);
    } else if (kind < 0.6) { // chaise brisée
      const ch = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.42), propMat);
      seat.position.y = 0.42;
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.04), propMat);
      back.position.set(0, 0.68, -0.19);
      ch.add(seat, back);
      for (const [lx, lz] of [[-0.18,-0.18],[0.18,-0.18],[-0.18,0.18],[0.18,0.18]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.04), propMat);
        leg.position.set(lx, 0.21, lz);
        ch.add(leg);
      }
      if (Math.random() < 0.5) ch.rotation.z = Math.PI / 2; // renversée
      ch.position.set(cx + (Math.random() - 0.5) * 1.4, ch.rotation.z ? 0.24 : 0, cz + (Math.random() - 0.5) * 1.4);
      ch.rotation.y = Math.random() * Math.PI * 2;
      ch.traverse(o => { o.castShadow = true; o.receiveShadow = true; });
      levelGroup.add(ch);
    } else if (kind < 0.8) { // sac mortuaire
      const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.2, 4, 8), bagMat);
      bag.position.set(cx + (Math.random() - 0.5) * 1.2, 0.34, cz + (Math.random() - 0.5) * 1.2);
      bag.rotation.set(Math.PI / 2, Math.random() * Math.PI, 0);
      bag.castShadow = true; bag.receiveShadow = true;
      levelGroup.add(bag);
    } else { // lit d'hôpital rouillé
      const bed = new THREE.Group();
      const mat = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 1.9), bagMat);
      mat.position.y = 0.55;
      bed.add(mat);
      for (const [lx, lz] of [[-0.4,-0.85],[0.4,-0.85],[-0.4,0.85],[0.4,0.85]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.05), metalMat);
        leg.position.set(lx, 0.25, lz);
        bed.add(leg);
      }
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 1.95), metalMat);
      frame.position.y = 0.48;
      bed.add(frame);
      bed.position.set(cx + (Math.random() - 0.5), 0, cz + (Math.random() - 0.5));
      bed.rotation.y = Math.random() * Math.PI;
      bed.traverse(o => { o.castShadow = true; o.receiveShadow = true; });
      levelGroup.add(bed);
    }
  }
}

// ---- armoires (cachettes) + décos supplémentaires ----
function wardRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function buildWardrobe(cx, cz, rotY, rnd) {
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a3520, roughness: 0.85 });
  const woodDark = new THREE.MeshStandardMaterial({ color: 0x33240f, roughness: 0.9 });
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.14, 2.1, 0.62), wood);
  body.position.y = 1.05;
  g.add(body);
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.09, 0.7), woodDark);
  cornice.position.y = 2.14;
  g.add(cornice);
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 0.68), woodDark);
  plinth.position.y = 0.06;
  g.add(plinth);
  const doorGeo = new THREE.BoxGeometry(0.5, 1.86, 0.04);
  const knobGeo = new THREE.SphereGeometry(0.028, 8, 8);
  const knobMat = new THREE.MeshStandardMaterial({ color: 0xb9985a, roughness: 0.35, metalness: 0.85 });
  for (const side of [-1, 1]) {
    const door = new THREE.Mesh(doorGeo, woodDark);
    door.position.set(side * 0.29, 1.07, 0.33);
    door.geometry.translate(0, 0, 0);
    door.position.x += side * 0.06;
    door.rotation.y = -side * 0.12;
    g.add(door);
    const knob = new THREE.Mesh(knobGeo, knobMat);
    knob.position.set(side * 0.08, 1.05, 0.36);
    g.add(knob);
  }
  g.position.set(cx, 0, cz);
  g.rotation.y = rotY;
  g.traverse(o => { o.castShadow = true; o.receiveShadow = true; });
  levelGroup.add(g);
  wardrobes.push({ group: g, x: cx, z: cz, rotY });
}
function buildWardrobes() {
  const rnd = wardRng(1337 + levelIdx * 7919);
  const spots = floorCells.filter(s => s.ch === '.' &&
    !(spawnCell && s.c === spawnCell.c && s.r === spawnCell.r) &&
    !(exitCell && s.c === exitCell.c && s.r === exitCell.r) &&
    !valveCells.some(v => v.c === s.c && v.r === s.r) &&
    !isLockedRoomCell(s.c, s.r) && !isDoorCell(s.c, s.r) &&
    [[1,0],[-1,0],[0,1],[0,-1]].some(([dc, dr]) => isSolidCell(s.c + dc, s.r + dr)));
  const taken = [];
  const n = 5;
  for (let i = 0; i < n; i++) {
    let best = null, bestScore = -1;
    for (let t = 0; t < 60; t++) {
      const s = spots[Math.floor(rnd() * spots.length)];
      if (!s) break;
      if (taken.some(o => Math.abs(o.c - s.c) + Math.abs(o.r - s.r) < 5)) continue;
      const dSpawn = Math.abs(s.c - (spawnCell ? spawnCell.c : 0)) + Math.abs(s.r - (spawnCell ? spawnCell.r : 0));
      if (dSpawn < 4) continue;
      const score = rnd();
      if (score > bestScore) { bestScore = score; best = s; }
    }
    if (!best) continue;
    taken.push(best);
    const sides = [[1,0,Math.PI/2],[-1,0,-Math.PI/2],[0,1,0],[0,-1,Math.PI]].filter(s => isSolidCell(best.c + s[0], best.r + s[1]));
    if (!sides.length) continue;
    const side = sides[Math.floor(rnd() * sides.length)];
    const cx = cellCenterX(best.c) + side[0] * (CELL / 2 - 0.42);
    const cz = cellCenterZ(best.r) + side[1] * (CELL / 2 - 0.42);
    buildWardrobe(cx, cz, side[2] + (rnd() - 0.5) * 0.06, rnd);
  }
  buildExtraProps(rnd);
}
function buildExtraProps(rnd) {
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x6b5230, roughness: 0.95 });
  const crateMat2 = new THREE.MeshStandardMaterial({ color: 0x57431f, roughness: 0.95 });
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x3f4a3a, roughness: 0.6, metalness: 0.55 });
  const shelfMat = new THREE.MeshStandardMaterial({ color: 0x41301c, roughness: 0.9 });
  const spots = floorCells.filter(s => s.ch === '.' &&
    !wardrobes.some(w => Math.hypot(w.x - cellCenterX(s.c), w.z - cellCenterZ(s.r)) < CELL));
  let n = 0;
  for (let i = 0; i < 26 && n < 14; i++) {
    const s = spots[Math.floor(rnd() * spots.length)];
    if (!s) break;
    if (Math.abs(s.c - (spawnCell ? spawnCell.c : 0)) + Math.abs(s.r - (spawnCell ? spawnCell.r : 0)) < 3) continue;
    if (valveCells.some(v => v.c === s.c && v.r === s.r)) continue;
    if (exitCell && s.c === exitCell.c && s.r === exitCell.r) continue;
    n++;
    const cx = cellCenterX(s.c) + (rnd() - 0.5) * 1.6, cz = cellCenterZ(s.r) + (rnd() - 0.5) * 1.6;
    const kind = rnd();
    if (kind < 0.34) {
      for (let k = 0; k < 2 + Math.floor(rnd() * 2); k++) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.5 + rnd() * 0.18, 0.42 + rnd() * 0.2, 0.5 + rnd() * 0.16), rnd() < 0.5 ? crateMat : crateMat2);
        box.position.set(cx + (rnd() - 0.5) * 0.5, 0.24 + k * 0.44, cz + (rnd() - 0.5) * 0.5);
        box.rotation.y = rnd() * Math.PI;
        box.castShadow = true; box.receiveShadow = true;
        levelGroup.add(box);
      }
    } else if (kind < 0.67) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.88, 14), barrelMat);
      barrel.position.set(cx, 0.44, cz);
      barrel.castShadow = true; barrel.receiveShadow = true;
      levelGroup.add(barrel);
      if (rnd() < 0.4) {
        const b2 = barrel.clone();
        b2.position.set(cx + 0.55, 0.44, cz + 0.2);
        levelGroup.add(b2);
      }
    } else {
      const shelf = new THREE.Group();
      for (const [lx, lz] of [[-0.6, -0.22],[0.6, -0.22],[-0.6, 0.22],[0.6, 0.22]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.5, 0.05), shelfMat);
        leg.position.set(lx, 0.75, lz);
        shelf.add(leg);
      }
      for (const hy of [0.5, 1.0, 1.5]) {
        const board = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.04, 0.5), shelfMat);
        board.position.y = hy;
        shelf.add(board);
      }
      shelf.position.set(cx, 0, cz);
      shelf.rotation.y = rnd() * Math.PI;
      shelf.traverse(o => { o.castShadow = true; o.receiveShadow = true; });
      levelGroup.add(shelf);
    }
  }
}
function resolveWardrobes(x, z, radius) {
  for (const w of wardrobes) {
    const dx = x - w.x, dz = z - w.z;
    if (Math.abs(dx) > 1.2 || Math.abs(dz) > 1.2) continue;
    const c = Math.cos(-w.rotY), s = Math.sin(-w.rotY);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    const hx = 0.6, hz = 0.36;
    const px = Math.max(-hx, Math.min(lx, hx)), pz = Math.max(-hz, Math.min(lz, hz));
    const ox = lx - px, oz = lz - pz;
    const d2 = ox * ox + oz * oz;
    if (d2 >= radius * radius) continue;
    const d = Math.sqrt(d2) || 0.001;
    const push = (radius - d) / d;
    let nx = lx + ox * push, nz = lz + oz * push;
    if (d2 === 0) { nx = lx + hx + radius; }
    const c2 = Math.cos(w.rotY), s2 = Math.sin(w.rotY);
    x = w.x + nx * c2 - nz * s2;
    z = w.z + nx * s2 + nz * c2;
  }
  return { x, z };
}

// ---- barricades (passages condamnés par des planches à arracher) ----
function buildBarricades() {
  const rnd = wardRng(9021 + levelIdx * 3571);
  const cands = floorCells.filter(s => s.ch === '.' &&
    !(spawnCell && s.c === spawnCell.c && s.r === spawnCell.r) &&
    !(exitCell && s.c === exitCell.c && s.r === exitCell.r) &&
    !valveCells.some(v => v.c === s.c && v.r === s.r) &&
    !isLockedRoomCell(s.c, s.r) && !isDoorCell(s.c, s.r) &&
    ((isSolidCell(s.c - 1, s.r) && isSolidCell(s.c + 1, s.r)) ||
     (isSolidCell(s.c, s.r - 1) && isSolidCell(s.c, s.r + 1))));
  const n = 4 + Math.floor(rnd() * 3);
  const used = [];
  for (let i = 0; i < n && cands.length; i++) {
    const s = cands[Math.floor(rnd() * cands.length)];
    if (used.some(o => Math.abs(o.c - s.c) + Math.abs(o.r - s.r) < 5)) continue;
    if (Math.abs(s.c - (spawnCell ? spawnCell.c : 0)) + Math.abs(s.r - (spawnCell ? spawnCell.r : 0)) < 7) continue;
    if (wardrobes.some(w => Math.hypot(w.x - cellCenterX(s.c), w.z - cellCenterZ(s.r)) < CELL)) continue;
    // sécurité : la sortie (et un chemin pour le Vestige) doivent rester joignables
    if (spawnCell && exitCell) {
      barricades.push({ c: s.c, r: s.r, removed: false });
      const okPlayer = !!bfsPath(spawnCell.c, spawnCell.r, exitCell.c, exitCell.r, true);
      const okMonster = !!bfsPath(spawnCell.c, spawnCell.r, exitCell.c, exitCell.r, false);
      barricades.pop();
      if (!okPlayer || !okMonster) continue;
    }
    used.push(s);
    const axisX = isSolidCell(s.c - 1, s.r) && isSolidCell(s.c + 1, s.r);
    const cx = cellCenterX(s.c), cz = cellCenterZ(s.r);
    const g = new THREE.Group();
    const plankMat = new THREE.MeshStandardMaterial({ color: 0x6e5230, roughness: 0.95 });
    const plankMat2 = new THREE.MeshStandardMaterial({ color: 0x5a4226, roughness: 0.95 });
    const nailMat = new THREE.MeshStandardMaterial({ color: 0x8a8a8a, roughness: 0.4, metalness: 0.9 });
    const nP = 2 + Math.floor(rnd() * 2);
    for (let p = 0; p < nP; p++) {
      const len = 2.5 + rnd() * 0.5;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(len, 0.28, 0.07), p % 2 ? plankMat2 : plankMat);
      plank.position.set((rnd() - 0.5) * 0.35, 0.75 + p * 0.62 + (rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.1);
      plank.rotation.z = (rnd() - 0.5) * 0.24;
      plank.rotation.x = (rnd() - 0.5) * 0.1;
      plank.castShadow = true; plank.receiveShadow = true;
      g.add(plank);
      for (const sx of [-1, 1]) {
        const nail = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), nailMat);
        nail.position.set(sx * (len / 2 - 0.18), plank.position.y, 0.045);
        g.add(nail);
      }
    }
    for (let d = 0; d < 3; d++) {
      const spl = new THREE.Mesh(new THREE.BoxGeometry(0.3 + rnd() * 0.4, 0.05, 0.08), plankMat2);
      spl.position.set(cx + (rnd() - 0.5) * 1.8, 0.03, cz + (rnd() - 0.5) * 1.8);
      spl.rotation.y = rnd() * Math.PI;
      spl.receiveShadow = true;
      levelGroup.add(spl);
    }
    g.position.set(cx, 0, cz);
    g.rotation.y = axisX ? 0 : Math.PI / 2;
    levelGroup.add(g);
    barricades.push({ c: s.c, r: s.r, x: cx, z: cz, group: g, removed: false, pull: 0 });
  }
}
function isBarricadeCell(c, r) {
  for (const b of barricades) if (!b.removed && b.c === c && b.r === r) return true;
  return false;
}
function nearestBarricade() {
  let best = null, bestD = 1.9;
  for (const b of barricades) {
    if (b.removed) continue;
    const d = Math.hypot(b.x - player.x, b.z - player.z);
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}

// ---- passages bas (dalle effondrée : accroupi obligatoire, le Vestige ne passe pas) ----
function buildCrawlPasses() {
  const rnd = wardRng(4242 + levelIdx * 777);
  const cands = floorCells.filter(s => s.ch === '.' &&
    !(spawnCell && s.c === spawnCell.c && s.r === spawnCell.r) &&
    !(exitCell && s.c === exitCell.c && s.r === exitCell.r) &&
    !valveCells.some(v => v.c === s.c && v.r === s.r) &&
    !barricades.some(b => b.c === s.c && b.r === s.r) &&
    !wardrobes.some(w => Math.hypot(w.x - cellCenterX(s.c), w.z - cellCenterZ(s.r)) < CELL) &&
    !isLockedRoomCell(s.c, s.r) && !isDoorCell(s.c, s.r) &&
    ((isSolidCell(s.c - 1, s.r) && isSolidCell(s.c + 1, s.r)) ||
     (isSolidCell(s.c, s.r - 1) && isSolidCell(s.c, s.r + 1))));
  const n = 2 + Math.floor(rnd() * 2);
  const used = [];
  const slabMat = new THREE.MeshStandardMaterial({ color: 0x6a675f, roughness: 0.95 });
  const slabMat2 = new THREE.MeshStandardMaterial({ color: 0x55524b, roughness: 0.95 });
  for (let i = 0; i < n && cands.length; i++) {
    const s = cands[Math.floor(rnd() * cands.length)];
    if (used.some(o => Math.abs(o.c - s.c) + Math.abs(o.r - s.r) < 6)) continue;
    used.push(s);
    const axisX = isSolidCell(s.c - 1, s.r) && isSolidCell(s.c + 1, s.r);
    const cx = cellCenterX(s.c), cz = cellCenterZ(s.r);
    const g = new THREE.Group();
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(axisX ? CELL + 0.4 : 2.3, 0.55, axisX ? 2.3 : CELL + 0.4), slabMat);
    slab.position.set((rnd() - 0.5) * 0.2, 1.62, (rnd() - 0.5) * 0.2);
    slab.rotation.z = (rnd() - 0.5) * 0.07;
    slab.rotation.x = (rnd() - 0.5) * 0.07;
    g.add(slab);
    for (const sy of [-1, 1]) {
      const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5 + rnd() * 0.28, 0), rnd() < 0.5 ? slabMat : slabMat2);
      chunk.position.set(axisX ? (rnd() - 0.5) * 1.5 : sy * 1.05, 0.35, axisX ? sy * 1.05 : (rnd() - 0.5) * 1.5);
      chunk.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      g.add(chunk);
      const rubble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16 + rnd() * 0.14, 0), slabMat2);
      rubble.position.set(axisX ? (rnd() - 0.5) * 2 : sy * (0.5 + rnd() * 0.5), 0.1, axisX ? sy * (0.5 + rnd() * 0.5) : (rnd() - 0.5) * 2);
      rubble.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      g.add(rubble);
    }
    g.traverse(o => { o.castShadow = true; o.receiveShadow = true; });
    g.position.set(cx, 0, cz);
    levelGroup.add(g);
    crawlCells.push({ c: s.c, r: s.r, x: cx, z: cz });
  }
}
function isCrawlCell(c, r) {
  for (const p of crawlCells) if (p.c === c && p.r === r) return true;
  return false;
}


// ============================================================
//  SALLES VERROUILLÉES + CLÉS (v13)
// ============================================================
const DOOR_LABELS = ['INFIRMERIE', 'RÉSERVE', 'ARCHIVES', 'MORGUE'];
const lockedDoors = [];
const lockedRoomCells = new Set();
const lrKey = (c, r) => c + ',' + r;
// v15 : ZONES SÛRES — l'intérieur des salles (même déverrouillées) + le départ : les monstres ne peuvent pas y entrer
const safeZoneCells = new Set();
function isSafeCell(c, r) { return safeZoneCells.has(lrKey(c, r)); }
function buildSafeZoneLights() {
  // lueur chaude dans chaque salle + marquage au sol
  for (const d of lockedDoors) {
    if (!d.cells || !d.cells.length) continue;
    let cx = 0, cz = 0;
    for (const s of d.cells) { cx += cellCenterX(s.c); cz += cellCenterZ(s.r); }
    cx /= d.cells.length; cz /= d.cells.length;
    const lamp = new THREE.PointLight(0xffd9a0, 1.1, 9, 2);
    lamp.position.set(cx, 2.7, cz);
    levelGroup.add(lamp);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.0, 1.25, 32),
      new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(cx, 0.02, cz);
    levelGroup.add(ring);
  }
}
function isDoorCell(c, r) { for (const d of lockedDoors) if (d.locked && d.c === c && d.r === r) return true; return false; }
function isLockedRoomCell(c, r) { return lockedRoomCells.has(lrKey(c, r)); }

// vérifie que toutes les cases non-mur restent joignables depuis le spawn
function gridFloodAll() {
  const grid = MAPS[levelIdx].map;
  let sc = -1, sr = -1;
  for (let r = 0; r < ROWS && sc < 0; r++) for (let c = 0; c < COLS; c++) if (grid[r][c] === 'S') { sc = c; sr = r; break; }
  if (sc < 0) return true;
  const seen = new Set([lrKey(sc, sr)]);
  const q = [[sc, sr]];
  while (q.length) {
    const cur = q.pop();
    for (const [dc, dr] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nc = cur[0] + dc, nr = cur[1] + dr;
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS || grid[nr][nc] === '#') continue;
      const k = lrKey(nc, nr);
      if (!seen.has(k)) { seen.add(k); q.push([nc, nr]); }
    }
  }
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++)
    if (grid[r][c] !== '#' && !seen.has(lrKey(c, r))) return false;
  return true;
}

// creuse 1 (niveau 1) ou 2 (niveau 2) salles verrouillées dans les blocs de murs,
// avec UNE seule porte d'accès (les autres débouchés sont murés, connexité vérifiée + revert)
function sealLockedRooms() {
  lockedDoors.length = 0;
  lockedRoomCells.clear();
  const grid = MAPS[levelIdx].map;
  const rnd = wardRng(3313 + levelIdx * 4441);
  let sc = 0, sr = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (grid[r][c] === 'S') { sc = c; sr = r; }
  const want = levelIdx === 0 ? 1 : 2;
  const placed = [];
  const anchors = [];
  for (let r = 2; r + 4 < ROWS - 1; r++) for (let c = 2; c + 5 < COLS - 1; c++) anchors.push({ c, r });
  for (let i = anchors.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = anchors[i]; anchors[i] = anchors[j]; anchors[j] = t; }
  const sizes = [[4, 3], [3, 4], [3, 3]];
  for (const a of anchors) {
    if (lockedDoors.length >= want) break;
    for (const [w, h] of sizes) {
      if (lockedDoors.length >= want) break;
      const c0 = a.c, r0 = a.r;
      if (c0 + w > COLS - 1 || r0 + h > ROWS - 1) continue;
      const ccx = c0 + (w - 1) / 2, ccr = r0 + (h - 1) / 2;
      if (Math.abs(ccx - sc) + Math.abs(ccr - sr) < 8) continue;
      if (placed.some(p => Math.abs(p.ccx - ccx) + Math.abs(p.ccr - ccr) < 7)) continue;
      // intérieur : pas de S/E/V, peu de sol existant
      let floorCount = 0, bad = false;
      const interior = [];
      for (let rr = r0; rr < r0 + h && !bad; rr++) for (let cc = c0; cc < c0 + w; cc++) {
        const ch = grid[rr][cc];
        if (ch === 'S' || ch === 'E' || ch === 'V') { bad = true; break; }
        if (ch === '.') floorCount++;
        interior.push({ c: cc, r: rr });
      }
      if (bad || floorCount > 5) continue;
      // anneau : pas de S/E/V (on risque de murer une case de l'anneau)
      let ringBad = false;
      for (let rr = r0 - 1; rr <= r0 + h && !ringBad; rr++) for (let cc = c0 - 1; cc <= c0 + w; cc++) {
        if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) continue;
        if (rr >= r0 && rr < r0 + h && cc >= c0 && cc < c0 + w) continue;
        const ch = grid[rr][cc];
        if (ch === 'S' || ch === 'E' || ch === 'V') { ringBad = true; break; }
      }
      if (ringBad) continue;
      // creuser + murer toutes les sorties sauf une (essaie chaque sortie comme porte)
      const saved = {};
      const save = (c, r) => { saved[c + ',' + r] = grid[r][c]; };
      for (const s of interior) { save(s.c, s.r); grid[s.r][s.c] = '.'; }
      const exits = [];
      for (const s of interior) for (const [dc, dr] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nc = s.c + dc, nr = s.r + dr;
        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
        if (nc >= c0 && nc < c0 + w && nr >= r0 && nr < r0 + h) continue;
        const ch = grid[nr][nc];
        if (ch !== '.' && ch !== 'S' && ch !== 'E' && ch !== 'V') continue;
        if (!exits.some(e => e.c === nc && e.r === nr)) exits.push({ c: nc, r: nr });
      }
      if (exits.length < 1) { for (const k in saved) { const p = k.split(','); grid[+p[1]][+p[0]] = saved[k]; } continue; }
      let done = false, door = null;
      for (const cand of exits) {
        const walled = [];
        for (const e of exits) {
          if (e.c === cand.c && e.r === cand.r) continue;
          save(e.c, e.r); grid[e.r][e.c] = '#'; walled.push(e);
        }
        for (const s of interior) grid[s.r][s.c] = '#';
        const floodOk = gridFloodAll();
        for (const s of interior) grid[s.r][s.c] = '.';
        if (floodOk) { done = true; door = cand; break; }
        for (const e of walled) grid[e.r][e.c] = saved[e.c + ',' + e.r];
      }
      if (!done) { for (const k in saved) { const p = k.split(','); grid[+p[1]][+p[0]] = saved[k]; } continue; }
      const adj = interior.find(s => Math.abs(s.c - door.c) + Math.abs(s.r - door.r) === 1);
      lockedDoors.push({
        id: 'door' + levelIdx + '_' + lockedDoors.length,
        label: DOOR_LABELS[lockedDoors.length + levelIdx * 2] || DOOR_LABELS[lockedDoors.length],
        c: door.c, r: door.r,
        x: cellCenterX(door.c), z: cellCenterZ(door.r),
        outDir: { dc: adj.c - door.c, dr: adj.r - door.r },
        cells: interior,
        locked: true, pivot: null, baseRotY: 0, openDelta: Math.PI / 2, glint: null, animT: 0
      });
      for (const s of interior) lockedRoomCells.add(lrKey(s.c, s.r));
      placed.push({ ccx, ccr });
    }
  }
}

// portes métal visibles : cadre + panneau inférieur plein + barreaux + serrure laiton
function buildLockedDoorMeshes() {
  for (const d of lockedDoors) {
    const steel = new THREE.MeshStandardMaterial({ color: 0x4a4f55, roughness: 0.45, metalness: 0.85 });
    const steel2 = new THREE.MeshStandardMaterial({ color: 0x33373c, roughness: 0.55, metalness: 0.8 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xb9985a, roughness: 0.3, metalness: 0.9 });
    const W = 2.7, H = 2.5;
    let hx, hz, baseRotY, openDelta;
    if (d.outDir.dr !== 0) { hx = d.x - 1.45; hz = d.z + d.outDir.dr * 1.5; baseRotY = 0; openDelta = -d.outDir.dr * Math.PI / 2; }
    else { hx = d.x + d.outDir.dc * 1.5; hz = d.z - 1.45; baseRotY = -Math.PI / 2; openDelta = d.outDir.dc * Math.PI / 2; }
    const g = new THREE.Group();
    g.position.set(hx, 0, hz);
    g.rotation.y = baseRotY;
    const pivot = new THREE.Group();
    g.add(pivot);
    const lower = new THREE.Mesh(new THREE.BoxGeometry(W, 1.15, 0.08), steel2);
    lower.position.set(W / 2, 0.575, 0);
    pivot.add(lower);
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(W, 0.14, 0.08), steel2);
    topRail.position.set(W / 2, 2.34, 0);
    pivot.add(topRail);
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(W, 0.08, 0.06), steel);
    midRail.position.set(W / 2, 1.62, 0);
    pivot.add(midRail);
    for (let i = 0; i < 8; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.12, 8), steel);
      bar.position.set(0.28 + i * (W - 0.56) / 7, 1.76, 0);
      pivot.add(bar);
    }
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.24, 0.1), brass);
    lock.position.set(W / 2, 1.02, 0);
    pivot.add(lock);
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 8), new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.9 }));
    hole.rotation.x = Math.PI / 2;
    hole.position.set(W / 2, 1.0, 0.02);
    pivot.add(hole);
    for (const ey of [0.16, 0.99]) for (const ex of [0.12, W - 0.12]) {
      const riv = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), steel);
      riv.position.set(ex, ey, 0.05);
      pivot.add(riv);
    }
    for (const hy of [0.45, 2.1]) {
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 8), steel);
      hinge.position.set(0.02, hy, 0);
      pivot.add(hinge);
    }
    for (const fx of [-0.05, W + 0.05]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.6, 0.16), steel2);
      post.position.set(fx, 1.3, 0);
      g.add(post);
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    levelGroup.add(g);
    d.pivot = pivot; d.baseRotY = baseRotY; d.openDelta = openDelta; d.animT = 0;
    const gl = glowSprite('rgba(255,210,120,1)', 0.7);
    gl.position.set(d.x + d.outDir.dc * 1.5, 1.15, d.z + d.outDir.dr * 1.5);
    levelGroup.add(gl);
    d.glint = gl;
  }
}

function nearestDoor() {
  let best = null, bestD = 1.9;
  for (const d of lockedDoors) {
    if (!d.locked) continue;
    const dist = Math.hypot(d.x - player.x, d.z - player.z);
    if (dist < bestD) { bestD = dist; best = d; }
  }
  return best;
}

function interactDoor(d) {
  if (!d.locked) return;
  if (!player.keyIds || !player.keyIds[d.id]) {
    toast('Porte ' + d.label + ' verrouillée — il te faut la clé.', 3200);
    playNoise(0.35, 240, 0.25, 'lowpass');
    emitNoise(player.x, player.z, 4);
    return;
  }
  d.locked = false;
  for (const s of d.cells) lockedRoomCells.delete(lrKey(s.c, s.r));
  if (d.glint) { levelGroup.remove(d.glint); d.glint = null; }
  d.animT = 0;
  pickupSound(true);
  whisper();
  camShake = Math.max(camShake, 0.4);
  emitNoise(player.x, player.z, 6);
  toast("Clé tournée — la porte " + d.label + " grince et s'ouvre…", 3600);
}

// clé dorée le plus loin possible de sa porte + butin (pile + munitions) dans chaque salle
function spawnKeysAndLoot() {
  if (!lockedDoors.length) return;
  const rnd = wardRng(5150 + levelIdx * 977);
  const gold = new THREE.MeshStandardMaterial({ color: 0xd8b24a, roughness: 0.25, metalness: 0.95, emissive: 0x6a4d10, emissiveIntensity: 0.35 });
  for (const d of lockedDoors) {
    const cands = floorCells.filter(s => s.ch === '.' && !isLockedRoomCell(s.c, s.r) && !isDoorCell(s.c, s.r) &&
      !(spawnCell && s.c === spawnCell.c && s.r === spawnCell.r));
    let best = null, bestScore = -1;
    for (let t2 = 0; t2 < 240 && cands.length; t2++) {
      const s = cands[Math.floor(rnd() * cands.length)];
      const dS = Math.abs(s.c - (spawnCell ? spawnCell.c : 0)) + Math.abs(s.r - (spawnCell ? spawnCell.r : 0));
      if (dS < 5) continue;
      const dist = Math.hypot(cellCenterX(s.c) - d.x, cellCenterZ(s.r) - d.z);
      const score = dist + (dist > 12 ? 6 : 0) + rnd() * 2;
      if (score > bestScore) { bestScore = score; best = s; }
    }
    if (best) {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 10, 18), gold);
      ring.rotation.x = Math.PI / 2;
      ring.position.x = -0.1;
      g.add(ring);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.24, 8), gold);
      shaft.rotation.z = Math.PI / 2;
      shaft.position.x = 0.05;
      g.add(shaft);
      const toothMat = gold;
      const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.05, 0.018), toothMat);
      tooth1.position.set(0.14, -0.045, 0);
      g.add(tooth1);
      const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.04, 0.018), toothMat);
      tooth2.position.set(0.08, -0.04, 0);
      g.add(tooth2);
      g.position.set(cellCenterX(best.c) + (rnd() - 0.5) * 1.2, 0.06, cellCenterZ(best.r) + (rnd() - 0.5) * 1.2);
      g.rotation.y = rnd() * Math.PI * 2;
      g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
      levelGroup.add(g);
      const glint = glowSprite('rgba(255,220,120,1)', 0.9);
      glint.position.set(g.position.x, 0.3, g.position.z);
      levelGroup.add(glint);
      const kl = new THREE.PointLight(0xffd24a, 1.2, 4, 2);
      kl.position.set(g.position.x, 0.4, g.position.z);
      levelGroup.add(kl);
      items.push({ mesh: g, glint, kind: 'key', taken: false, data: d.id, label: d.label, light: kl, ph: rnd() * 6.28 });
    }
    const cells2 = d.cells.slice();
    for (const kind of ['battery', 'ammo']) {
      if (!cells2.length) break;
      const s = cells2.splice(Math.floor(rnd() * cells2.length), 1)[0];
      const lg = new THREE.Group();
      if (kind === 'battery') {
        const dark = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.5, metalness: 0.4 });
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 12), dark);
        lg.add(body);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 10), new THREE.MeshStandardMaterial({ color: 0xc9955a, roughness: 0.35, metalness: 0.9 }));
        cap.position.y = 0.125;
        lg.add(cap);
      } else {
        const olive = new THREE.MeshStandardMaterial({ color: 0x4d5539, roughness: 0.7 });
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.2), olive);
        box.position.y = 0.08;
        lg.add(box);
        const brassTip = new THREE.MeshStandardMaterial({ color: 0xb9985a, roughness: 0.3, metalness: 0.9 });
        for (let i = 0; i < 4; i++) {
          const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.07, 8), brassTip);
          tip.rotation.z = Math.PI / 2;
          tip.position.set(-0.09 + i * 0.06, 0.19, 0);
          lg.add(tip);
        }
      }
      lg.position.set(cellCenterX(s.c) + (rnd() - 0.5) * 1.4, 0, cellCenterZ(s.r) + (rnd() -0.5) * 1.4);
      lg.rotation.y = rnd() * Math.PI * 2;
      lg.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
      levelGroup.add(lg);
      const gl2 = glowSprite(kind === 'battery' ? 'rgba(224,201,76,1)' : 'rgba(224,138,60,1)', 0.6);
      gl2.position.set(lg.position.x, 0.26, lg.position.z);
      levelGroup.add(gl2);
      items.push({ mesh: lg, glint: gl2, kind, taken: false, ph: rnd() * 6.28 });
    }
  }
}

// ---- caisse du fusil à pompe ----
let shotgunCrate = null;
function buildShotgunCrate() {
  const rnd = wardRng(777 + levelIdx * 313);
  const cands = floorCells.filter(s => s.ch === '.' &&
    Math.abs(s.c - (spawnCell ? spawnCell.c : 0)) + Math.abs(s.r - (spawnCell ? spawnCell.r : 0)) > 5 &&
    !(exitCell && s.c === exitCell.c && s.r === exitCell.r) &&
    !valveCells.some(v => v.c === s.c && v.r === s.r) &&
    !isBarricadeCell(s.c, s.r) && !isCrawlCell(s.c, s.r) &&
    !isLockedRoomCell(s.c, s.r) && !isDoorCell(s.c, s.r) &&
    !wardrobes.some(w => Math.hypot(w.x - cellCenterX(s.c), w.z - cellCenterZ(s.r)) < CELL));
  if (!cands.length) return;
  const s = cands[Math.floor(rnd() * cands.length)];
  const cx = cellCenterX(s.c), cz = cellCenterZ(s.r);
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x5d4526, roughness: 0.9 });
  const wood2 = new THREE.MeshStandardMaterial({ color: 0x4a3620, roughness: 0.9 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.5), wood);
  box.position.y = 0.21;
  g.add(box);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.06, 0.55), wood2);
  lid.position.set(0, 0.45, -0.12);
  lid.rotation.x = -0.9;
  g.add(lid);
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x777c80, roughness: 0.4, metalness: 0.85 });
  for (const sx of [-0.3, 0.3]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.54), strapMat);
    strap.position.set(sx, 0.22, 0);
    g.add(strap);
  }
  const glint = glowSprite('rgba(255,180,80,1)', 0.7);
  glint.position.set(cx, 0.5, cz);
  levelGroup.add(glint);
  const cl = new THREE.PointLight(0xffb050, 0.9, 3, 2);
  cl.position.set(cx, 0.6, cz);
  levelGroup.add(cl);
  const cr = { group: g, lid, gunMesh: null, glint, light: cl, x: cx, z: cz, opened: false };
  addCrateGun(cr, rnd);
  g.traverse(o => { o.castShadow = true; o.receiveShadow = true; });
  g.position.set(cx, 0, cz);
  g.rotation.y = rnd() * Math.PI;
  levelGroup.add(g);
  shotgunCrate = cr;
}
function addCrateGun(cr, rnd) {
  if (cr.gunMesh || !gltfCache.shotgun) return;
  const gunMesh = gltfCache.shotgun.scene.clone(true);
  const b = new THREE.Box3().setFromObject(gunMesh);
  const size = b.getSize(new THREE.Vector3());
  gunMesh.scale.setScalar(0.7 / Math.max(size.x, 0.001));
  gunMesh.rotation.y = (rnd ? (rnd() - 0.5) * 0.5 : 0);
  gunMesh.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(gunMesh);
  const c2 = b2.getCenter(new THREE.Vector3());
  gunMesh.position.set(-c2.x, 0.34 - b2.min.y, -c2.z);
  gunMesh.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  cr.group.add(gunMesh);
  cr.gunMesh = gunMesh;
}
function nearestCrate() {
  if (!shotgunCrate || shotgunCrate.opened) return null;
  const d = Math.hypot(shotgunCrate.x - player.x, shotgunCrate.z - player.z);
  return d < 1.9 ? shotgunCrate : null;
}
function openCrate(cr) {
  cr.opened = true;
  cr.gunMesh.visible = false;
  cr.lid.rotation.x = -2.3;
  cr.lid.position.set(0, 0.28, -0.42);
  cr.glint.visible = false;
  cr.light.intensity = 0;
  pickupSound(false);
  playNoise(0.25, 190, 0.28);
  emitNoise(player.x, player.z, 8);
  if (!shotgunRig.owned) {
    shotgunRig.owned = true;
    shotgunRig.mag = shotgunRig.magSize;
    shotgunRig.reserve = 6;
    applyShotgunModel();
    switchWeapon();
    const wb = document.getElementById('btn-weapon');
    if (wb) wb.style.display = '';
    toast('FUSIL À POMPE ! Deux coups par chargeur, cartouches rares.\n[X] ou bouton POMPE pour changer d\'arme.', 5200);
  } else {
    shotgunRig.reserve += 4;
    toast('+4 cartouches de calibre 12', 3000);
  }
  updateHUD();
}

// ---- props réalistes GLB : mur béton éventré + caisses militaires ----
function buildRealisticProps() {
  if (!realPropsGroup) return;
  // recharge propre (les GLB arrivent souvent après le build du niveau)
  while (realPropsGroup.children.length) realPropsGroup.remove(realPropsGroup.children[0]);
  const rnd = wardRng(9101 + levelIdx * 733);
  const nearBusy = (x, z) => wardrobes.some(w => Math.hypot(w.x - x, w.z - z) < CELL * 1.3) ||
    (shotgunCrate && Math.hypot(shotgunCrate.x - x, shotgunCrate.z - z) < CELL * 1.3);
  const cellBusy = (s) => isBarricadeCell(s.c, s.r) || isCrawlCell(s.c, s.r) ||
    (exitCell && s.c === exitCell.c && s.r === exitCell.r) ||
    (spawnCell && s.c === spawnCell.c && s.r === spawnCell.r) ||
    valveCells.some(v => v.c === s.c && v.r === s.r) ||
    nearBusy(cellCenterX(s.c), cellCenterZ(s.r));

  // 1) mur éventré (béton + armatures, photoréaliste) plaqué contre 1-2 murs
  const breachSrc = gltfCache.wallbreach;
  if (breachSrc) {
    const src = breachSrc.scene;
    const b0 = new THREE.Box3().setFromObject(src);
    const sz0 = b0.getSize(new THREE.Vector3());
    const cands = floorCells.filter(s => s.ch === '.' &&
      Math.abs(s.c - spawnCell.c) + Math.abs(s.r - spawnCell.r) > 7 && !cellBusy(s))
      .sort(() => rnd() - 0.5);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let placed = 0;
    const usedCells = [];
    for (const s of cands) {
      if (placed >= 2) break;
      if (usedCells.some(u => Math.abs(u.c - s.c) + Math.abs(u.r - s.r) < 6)) continue;
      const wd = dirs.find(([dc, dr]) => isSolidCell(s.c + dc, s.r + dr));
      if (!wd) continue;
      const cx = cellCenterX(s.c), cz = cellCenterZ(s.r);
      const g = src.clone(true);
      // natif : largeur 3.52 le long de Z, épaisseur 0.79 le long de X (face détaillée = −X, vérifiée visuellement), hauteur 2.58 sur Y
      const sc = Math.min(2.7 / Math.max(sz0.y, 0.01), 2.8 / Math.max(sz0.z, 0.01));
      g.scale.setScalar(sc);
      g.updateMatrixWorld(true);
      // on plaque le modèle contre le mur DÉTECTÉ, dos au mur, face détaillée vers le couloir
      g.rotation.y = wd[0] === 1 ? 0 : wd[0] === -1 ? Math.PI : (wd[1] === 1 ? -Math.PI / 2 : Math.PI / 2);
      g.updateMatrixWorld(true);
      const b2 = new THREE.Box3().setFromObject(g);
      const c2 = b2.getCenter(new THREE.Vector3());
      // dos du modèle affleurant au plan du mur (centre décalé vers la chambre de depth/2) ; l'axe d'épaisseur natif est X
      const depth = sz0.x * sc;
      g.position.x += (cx + wd[0] * (CELL / 2 - 0.02 - depth / 2)) - c2.x;
      g.position.z += (cz + wd[1] * (CELL / 2 - 0.02 - depth / 2)) - c2.z;
      g.position.y += -b2.min.y;
      g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      realPropsGroup.add(g);
      usedCells.push({ c: s.c, r: s.r });
      placed++;
    }
  }

  // 2) caisses militaires réalistes éparpillées
  const crateSrc = gltfCache.ammocrate;
  if (crateSrc) {
    const src = crateSrc.scene;
    const b0 = new THREE.Box3().setFromObject(src);
    const sz0 = b0.getSize(new THREE.Vector3());
    const cands = floorCells.filter(s => s.ch === '.' &&
      Math.abs(s.c - spawnCell.c) + Math.abs(s.r - spawnCell.r) > 4 && !cellBusy(s))
      .sort(() => rnd() - 0.5).slice(0, 3);
    for (const s of cands) {
      const g = src.clone(true);
      const want = 0.62 / Math.max(sz0.x, sz0.z, 0.01);
      g.scale.setScalar(want);
      g.updateMatrixWorld(true);
      const b2 = new THREE.Box3().setFromObject(g);
      const c2 = b2.getCenter(new THREE.Vector3());
      g.position.set(0, 0, 0);
      g.position.x = cellCenterX(s.c) + (rnd() - 0.5) * 1.2 - c2.x;
      g.position.z = cellCenterZ(s.r) + (rnd() - 0.5) * 1.2 - c2.z;
      g.position.y = -b2.min.y;
      g.rotation.y = rnd() * Math.PI * 2;
      g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      realPropsGroup.add(g);
    }
  }
}

// ---- flaques d'eau (plus denses aux douches) ----
function buildPuddles() {
  const rnd = wardRng(5150 + levelIdx * 911);
  const geo = new THREE.CircleGeometry(1, 18);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x0d1416, roughness: 0.12, metalness: 0.25,
    transparent: true, opacity: 0.72
  });
  const spots = floorCells.filter(s => s.ch === '.' &&
    !(spawnCell && s.c === spawnCell.c && s.r === spawnCell.r) &&
    !(exitCell && s.c === exitCell.c && s.r === exitCell.r));
  const n = 10;
  for (let i = 0; i < n && spots.length; i++) {
    const s = spots[Math.floor(rnd() * spots.length)];
    const zone = zoneOf(s.c, s.r);
    if (rnd() > (zone === 1 ? 0.85 : 0.4)) continue;
    const p = new THREE.Mesh(geo, mat);
    const rr = 0.5 + rnd() * 0.75;
    p.rotation.x = -Math.PI / 2;
    p.rotation.z = rnd() * Math.PI;
    p.scale.set(rr, rr * (0.6 + rnd() * 0.5), 1);
    p.position.set(cellCenterX(s.c) + (rnd() - 0.5) * 1.4, 0.02, cellCenterZ(s.r) + (rnd() - 0.5) * 1.4);
    p.receiveShadow = true;
    levelGroup.add(p);
  }
}
function nearestWardrobe() {
  let best = null, bestD = 1.7;
  for (const w of wardrobes) {
    const fx = w.x + Math.sin(w.rotY) * 0.62, fz = w.z + Math.cos(w.rotY) * 0.62;
    const d = Math.min(
      Math.hypot(fx - player.x, fz - player.z),
      Math.hypot(w.x - player.x, w.z - player.z));
    if (d < bestD) { bestD = d; best = w; }
  }
  return best;
}
function hidePlayer(w) {
  player.hidden = true;
  player.hideW = w;
  player.yaw = w.rotY;
  player.pitch = 0;
  player.preHide = { x: player.x, z: player.z };
  playSample('door', { vol: 0.3, rate: 1.15, once: true });
  playSample('breath', { vol: 0.22, loop: true, once: true });
  const ov = $('hide-overlay');
  if (ov) ov.classList.add('active');
  toast('Tu retiens ton souffle. [ E ] pour sortir.', 2600);
}
function unhidePlayer() {
  const w = player.hideW;
  player.hidden = false;
  player.hideW = null;
  if (w) {
    const fx = w.x + Math.sin(w.rotY) * 0.85, fz = w.z + Math.cos(w.rotY) * 0.85;
    const np = collideMove(player.x, player.z, fx - player.x, fz - player.z, player.radius);
    player.x = np.x; player.z = np.z;
  }
  stopSample('breath');
  playSample('door', { vol: 0.26, rate: 1.3, once: true });
  const ov = $('hide-overlay');
  if (ov) ov.classList.remove('active');
}

// ---- débris (gravats, planches, papiers, sang) ----
function buildDebris() {
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x5a564e, roughness: 1 });
  const rockMat2 = new THREE.MeshStandardMaterial({ color: 0x45413a, roughness: 1 });
  const plankMat = new THREE.MeshStandardMaterial({ color: 0x4d3d28, roughness: 0.95 });
  const paperMat = new THREE.MeshStandardMaterial({ map: paperTex, roughness: 0.9, side: THREE.DoubleSide });
  const bloodMat = new THREE.MeshStandardMaterial({ color: 0x3a0808, roughness: 0.35, metalness: 0.1 });
  const ceilDebrisMat = new THREE.MeshStandardMaterial({ color: 0x8a887e, roughness: 1 });
  const rnd = floorCells.filter(s => s.ch === '.');

  const place = (mesh, s, spread, y, target) => {
    mesh.position.x = cellCenterX(s.c) + (Math.random() - 0.5) * spread;
    mesh.position.z = cellCenterZ(s.r) + (Math.random() - 0.5) * spread;
    mesh.position.y = y;
    mesh.rotation.y = Math.random() * Math.PI * 2;
    (target || levelGroup).add(mesh);
  };

  // tas de gravats — vrais morceaux de débris GLB (suie, terre, plaques tordues, éclats) si dispo
  const debrisSrc = gltfCache.debris;
  const debrisNodes = debrisSrc ? debrisSrc.scene.children.filter(ch => ch.isMesh || ch.children.length) : [];
  for (let i = 0; i < 22; i++) {
    const s = rnd[Math.floor(Math.random() * rnd.length)];
    const pile = new THREE.Group();
    if (debrisNodes.length) {
      const nRocks = 2 + Math.floor(Math.random() * 3);
      for (let k = 0; k < nRocks; k++) {
        const node = debrisNodes[Math.floor(Math.random() * debrisNodes.length)].clone(true);
        const b = new THREE.Box3().setFromObject(node);
        const sz = b.getSize(new THREE.Vector3());
        const want = 0.16 + Math.random() * 0.24;
        node.scale.setScalar(want / Math.max(sz.x, sz.y, sz.z, 0.01));
        node.updateMatrixWorld(true);
        const b2 = new THREE.Box3().setFromObject(node);
        node.position.y = -b2.min.y + 0.01;
        node.position.x = (Math.random() - 0.5) * 0.55;
        node.position.z = (Math.random() - 0.5) * 0.55;
        node.rotation.y = Math.random() * Math.PI * 2;
        node.rotation.z = (Math.random() - 0.5) * 0.5;
        node.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        pile.add(node);
      }
      place(pile, s, 2.0, 0, realPropsGroup);
      continue;
    } else {
      const nRocks = 3 + Math.floor(Math.random() * 4);
      for (let k = 0; k < nRocks; k++) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08 + Math.random() * 0.14, 0), Math.random() < 0.5 ? rockMat : rockMat2);
        rock.position.set((Math.random() - 0.5) * 0.5, 0.05 + Math.random() * 0.1, (Math.random() - 0.5) * 0.5);
        rock.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        rock.castShadow = true;
        pile.add(rock);
      }
    }
    place(pile, s, 2.0, 0);
  }
  // planches
  for (let i = 0; i < 16; i++) {
    const s = rnd[Math.floor(Math.random() * rnd.length)];
    const plank = new THREE.Mesh(new THREE.BoxGeometry(1.2 + Math.random() * 0.8, 0.05, 0.16), plankMat);
    plank.rotation.z = (Math.random() - 0.5) * 0.15;
    plank.castShadow = true;
    place(plank, s, 2.2, 0.04);
  }
  // papiers éparpillés
  for (let i = 0; i < 46; i++) {
    const s = rnd[Math.floor(Math.random() * rnd.length)];
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.3), paperMat);
    p.rotation.x = -Math.PI / 2 + (Math.random() - 0.5) * 0.15;
    place(p, s, 2.6, 0.012 + Math.random() * 0.01);
  }
  // flaques de sang
  for (let i = 0; i < 14; i++) {
    const s = rnd[Math.floor(Math.random() * rnd.length)];
    const pool = new THREE.Mesh(new THREE.CircleGeometry(0.3 + Math.random() * 0.5, 14), bloodMat);
    pool.rotation.x = -Math.PI / 2;
    place(pool, s, 2.2, 0.008);
  }
  // débris de plafond
  for (let i = 0; i < 18; i++) {
    const s = rnd[Math.floor(Math.random() * rnd.length)];
    const tile = new THREE.Mesh(new THREE.BoxGeometry(0.5 + Math.random() * 0.4, 0.03, 0.5 + Math.random() * 0.4), ceilDebrisMat);
    tile.rotation.y = Math.random() * Math.PI;
    tile.position.x = cellCenterX(s.c) + (Math.random() - 0.5) * 2.2;
    tile.position.z = cellCenterZ(s.r) + (Math.random() - 0.5) * 2.2;
    tile.position.y = 0.02;
    levelGroup.add(tile);
  }
  // poussière du plafond qui pend (fils)
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 });
  for (let i = 0; i < 10; i++) {
    const s = rnd[Math.floor(Math.random() * rnd.length)];
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.6 + Math.random() * 0.8, 4), wireMat);
    wire.position.set(cellCenterX(s.c) + (Math.random() - 0.5) * 2, WALL_H - 0.5, cellCenterZ(s.r) + (Math.random() - 0.5) * 2);
    wire.rotation.z = (Math.random() - 0.5) * 0.4;
    levelGroup.add(wire);
  }
}

// ---- poussière en suspension ----
let dust = null;
function buildDust() {
  if (dust) { scene.remove(dust); dust.geometry.dispose(); dust.material.dispose(); }
  const N = isTouch ? 250 : 500;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = Math.random() * COLS * CELL;
    pos[i * 3 + 1] = 0.2 + Math.random() * 2.4;
    pos[i * 3 + 2] = Math.random() * ROWS * CELL;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  dust = new THREE.Points(geo, new THREE.PointsMaterial({
    color: 0x99917e, size: 0.042, transparent: true, opacity: 0.3, depthWrite: false,
  }));
  scene.add(dust);
}

// ---- lampes suspendues vacillantes (v14) ----
const hangLamps = [];
function buildHangingLamps() {
  hangLamps.length = 0;
  const cands = floorCells.filter(s => s.ch === '.' && !isBarricadeCell(s.c, s.r) && !isCrawlCell(s.c, s.r) && !isDoorCell(s.c, s.r) && !isLockedRoomCell(s.c, s.r));
  const n = Math.min(isTouch ? 5 : 8, cands.length);
  for (let i = 0; i < n; i++) {
    const s = cands.splice(Math.floor(Math.random() * cands.length), 1)[0];
    const g = new THREE.Group();
    const x = cellCenterX(s.c) + (Math.random() - 0.5) * 1.2, z = cellCenterZ(s.r) + (Math.random() - 0.5) * 1.2;
    const cordLen = 0.5 + Math.random() * 0.7;
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, cordLen, 5), new THREE.MeshStandardMaterial({ color: 0x181818, roughness: 0.9 }));
    cord.position.y = -cordLen / 2; g.add(cord);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.24, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0x5c6158, roughness: 0.6, metalness: 0.7, side: THREE.DoubleSide }));
    shade.position.y = -cordLen; g.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshStandardMaterial({ color: 0x1a1408, emissive: 0xffd9a0, emissiveIntensity: 0 }));
    bulb.position.y = -cordLen - 0.1; g.add(bulb);
    const l = new THREE.PointLight(0xffd9a0, 0, 7.5, 2);
    l.position.y = -cordLen - 0.12; g.add(l);
    g.position.set(x, WALL_H - 0.02, z);
    levelGroup.add(g);
    hangLamps.push({ g, swing: (Math.random() - 0.5) * 0.6, swingT: Math.random() * 6 });
    flickerLights.push({ light: l, panel: bulb, base: 0.75 + Math.random() * 0.55, t: Math.random() * 10 });
  }
}

// ---- items réalistes ----
function spawnLevelItems() {
  const candidates = floorCells.filter(s => s.ch === '.' &&
    Math.abs(s.c - spawnCell.c) + Math.abs(s.r - spawnCell.r) > 6 &&
    !isLockedRoomCell(s.c, s.r) && !isDoorCell(s.c, s.r));
  const pick = (minGap, taken) => {
    for (let tries = 0; tries < 500; tries++) {
      const s = candidates[Math.floor(Math.random() * candidates.length)];
      if (taken.every(t => Math.abs(t.c - s.c) + Math.abs(t.r - s.r) >= minGap)) return s;
    }
    return candidates[Math.floor(Math.random() * candidates.length)];
  };
  const taken = [];
  const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xd9cfc0, roughness: 0.55 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xb9985a, roughness: 0.3, metalness: 0.9 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x8a8f94, roughness: 0.35, metalness: 0.85 });

  // fusibles (niveau 1) : corps BLANC lumineux + capsules métalliques, très visibles
  // dispersés : un par quadrant de la carte (jamais tous du même côté)
  const fuseCount = levelIdx === 0 ? FUSES_NEEDED : 0;
  const midC = COLS / 2, midR = ROWS / 2;
  const quads = [[0, 0], [1, 0], [0, 1], [1, 1]].sort(() => Math.random() - 0.5);
  for (let i = 0; i < fuseCount; i++) {
    let s = null;
    for (let tries = 0; tries < 400 && !s; tries++) {
      const q = quads[i % 4];
      const c0 = candidates.filter(c0s => ((c0s.c < midC ? 0 : 1) === q[0]) && ((c0s.r < midR ? 0 : 1) === q[1]) &&
        taken.every(t => Math.abs(t.c - c0s.c) + Math.abs(t.r - c0s.r) >= 4));
      if (c0.length) s = c0[Math.floor(Math.random() * c0.length)];
    }
    if (!s) s = pick(4, taken);
    taken.push(s);
    const g = new THREE.Group();
    const fuseMat = new THREE.MeshStandardMaterial({ color: 0xf7f7f0, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.3 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 12), fuseMat);
    body.rotation.z = Math.PI / 2;
    g.add(body);
    for (const sx of [-0.105, 0.105]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.05, 12), brassMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = sx;
      g.add(cap);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), steelMat);
      tip.position.x = sx * 1.4;
      g.add(tip);
    }
    g.rotation.y = Math.random() * Math.PI;
    g.position.set(cellCenterX(s.c) + (Math.random() - 0.5), 0.07, cellCenterZ(s.r) + (Math.random() - 0.5));
    levelGroup.add(g);
    const glint = glowSprite('rgba(255,255,255,1)', 0.85);
    glint.position.set(g.position.x, 0.28, g.position.z);
    levelGroup.add(glint);
    const fl = new THREE.PointLight(0xffffff, 1.1, 3.6, 2);
    fl.position.set(g.position.x, 0.35, g.position.z);
    levelGroup.add(fl);
    items.push({ mesh: g, glint, kind: 'fuse', taken: false, data: i, light: fl });
  }

  // piles : corps avec étiquette, culot cuivré (plus nombreuses)
  const batCount = isHard() ? 4 : (levelIdx === 0 ? 7 : 6);
  for (let i = 0; i < batCount; i++) {
    const s = pick(3, taken); taken.push(s);
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 12),
      new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.5 }));
    g.add(body);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 10), brassMat);
    cap.position.y = 0.13;
    g.add(cap);
    g.rotation.z = Math.PI / 2 + (Math.random() - 0.5) * 0.2;
    g.rotation.y = Math.random() * Math.PI;
    g.position.set(cellCenterX(s.c) + (Math.random() - 0.5), 0.07, cellCenterZ(s.r) + (Math.random() - 0.5));
    levelGroup.add(g);
    items.push({ mesh: g, kind: 'battery', taken: false });
  }

  // munitions : boîte + cartouches apparentes
  const ammoCount = isHard() ? 2 : (levelIdx === 0 ? 4 : 5);
  for (let i = 0; i < ammoCount; i++) {
    const s = pick(3, taken); taken.push(s);
    const g = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x2e3226, roughness: 0.7 }));
    g.add(box);
    for (let k = 0; k < 4; k++) {
      const bullet = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.045, 6), brassMat);
      bullet.position.set(-0.05 + k * 0.033, 0.05, 0);
      g.add(bullet);
    }
    g.rotation.y = Math.random() * Math.PI;
    g.position.set(cellCenterX(s.c) + (Math.random() - 0.5), 0.05, cellCenterZ(s.r) + (Math.random() - 0.5));
    levelGroup.add(g);
    const glint = glowSprite('rgba(255,220,140,1)', 0.4);
    glint.position.set(g.position.x, 0.2, g.position.z);
    levelGroup.add(glint);
    items.push({ mesh: g, glint, kind: 'ammo', taken: false });
  }

  // documents : petites piles de papiers froissés
  NOTES.forEach((n, i) => {
    if (notesFound.includes(i)) return;
    const s = pick(3, taken); taken.push(s);
    const g = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.4),
        new THREE.MeshStandardMaterial({ map: paperTex, roughness: 0.9, side: THREE.DoubleSide, emissive: 0x8a93a0, emissiveIntensity: 0.12 }));
      sheet.rotation.x = -Math.PI / 2;
      sheet.rotation.z = Math.random() * Math.PI;
      sheet.position.set((Math.random() - 0.5) * 0.12, 0.012 + k * 0.004, (Math.random() - 0.5) * 0.12);
      g.add(sheet);
    }
    g.position.set(cellCenterX(s.c) + (Math.random() - 0.5), 0.02, cellCenterZ(s.r) + (Math.random() - 0.5));
    levelGroup.add(g);
    items.push({ mesh: g, kind: 'note', taken: false, data: i });
  });
}

// ---- sorties ----
let exitDoor = null, exitSign = null, drainGrate = null;
function buildExitDoor() {
  exitDoor = new THREE.Mesh(
    new THREE.BoxGeometry(CELL * 0.9, WALL_H * 0.85, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x2e2a24, roughness: 0.6, metalness: 0.5 })
  );
  exitDoor.position.set(cellCenterX(exitCell.c), WALL_H * 0.425, cellCenterZ(exitCell.r) + CELL * 0.35);
  exitDoor.castShadow = true;
  levelGroup.add(exitDoor);
  exitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 0.5),
    new THREE.MeshStandardMaterial({ color: 0x110000, emissive: 0xa41f1f, emissiveIntensity: 1.4 })
  );
  exitSign.position.set(exitDoor.position.x, WALL_H * 0.8, exitDoor.position.z - 0.2);
  exitSign.rotation.y = Math.PI;
  levelGroup.add(exitSign);
  drainGrate = null;
}
function buildDrain() {
  drainGrate = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(CELL * 0.8, 0.12, 0.5),
    new THREE.MeshStandardMaterial({ color: 0x3a3f42, roughness: 0.5, metalness: 0.7 }));
  drainGrate.add(frame);
  const bars = new THREE.Mesh(new THREE.BoxGeometry(CELL * 0.7, 0.04, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x0a0c0d, roughness: 0.3, metalness: 0.9 }));
  bars.position.y = 0.06;
  drainGrate.add(bars);
  drainGrate.position.set(cellCenterX(exitCell.c), 0.06, cellCenterZ(exitCell.r));
  levelGroup.add(drainGrate);
  exitDoor = null; exitSign = null;
}
function buildValves() {
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x6a6f74, roughness: 0.4, metalness: 0.8 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0x7a1616, roughness: 0.5, metalness: 0.4 });
  valveCells.forEach((s, i) => {
    const g = new THREE.Group();
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.6, 10), steelMat);
    pipe.position.y = 1.1;
    g.add(pipe);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 8, 18), redMat);
    wheel.position.y = 1.35;
    wheel.rotation.y = Math.PI / 2;
    g.add(wheel);
    g.position.set(cellCenterX(s.c), 0, cellCenterZ(s.r) - CELL * 0.35);
    levelGroup.add(g);
    valves.push({ mesh: g, wheel, opened: false, anim: 0, c: s.c, r: s.r });
  });
}

// ============================================================
//  JOUEUR
// ============================================================
const player = {
  x: 0, z: 0, yaw: Math.PI, pitch: 0,
  walkSpeed: 3.9, sprintSpeed: 7.2, crouchSpeed: 1.8,
  stamina: 1, battery: 1, crouch: false, exhausted: false, regenDelay: 0,
  radius: 0.35, fuses: 0, valvesOpened: 0,
  alive: true, won: false, stepAcc: 0,
  hidden: false, hideW: null,
};
const EYE_H = 1.68, EYE_CROUCH = 1.0;
let bobT = 0, camShake = 0;

const input = { fwd: 0, strafe: 0, sprint: false, crouch: false, useHeld: false };

function collideMove(px, pz, dx, dz, radius) {
  const solid = (x, z) => {
    const minC = worldToCellX(x - radius), maxC = worldToCellX(x + radius);
    const minR = worldToCellZ(z - radius), maxR = worldToCellZ(z + radius);
    for (let c = minC; c <= maxC; c++) for (let r = minR; r <= maxR; r++) {
      if (!isSolidCell(c, r) && !isBarricadeCell(c, r) && !isLockedRoomCell(c, r)) {
        // passage bas : infranchissable si debout (accroupi requis)
        if (!isCrawlCell(c, r) || player.crouch) continue;
      }
      const nx = Math.max(cellCenterX(c) - CELL / 2, Math.min(x, cellCenterX(c) + CELL / 2));
      const nz = Math.max(cellCenterZ(r) - CELL / 2, Math.min(z, cellCenterZ(r) + CELL / 2));
      if ((x - nx) ** 2 + (z - nz) ** 2 < radius * radius) return true;
    }
    return false;
  };
  let nx = px, nz = pz;
  if (!solid(px + dx, pz)) nx = px + dx;
  if (!solid(nx, pz + dz)) nz = pz + dz;
  if (wardrobes.length) ({ x: nx, z: nz } = resolveWardrobes(nx, nz, radius));
  return { x: nx, z: nz };
}

const flashlight = new THREE.SpotLight(0xfff2d0, 26, 26, 0.44, 0.45, 1.6);
flashlight.castShadow = true;
flashlight.shadow.mapSize.set(isTouch ? 512 : 1024, isTouch ? 512 : 1024);
flashlight.shadow.camera.near = 0.2;
flashlight.shadow.camera.far = 28;
flashlight.shadow.bias = -0.004;
camera.add(flashlight);
flashlight.position.set(0.22, -0.18, 0.1);
const flashTarget = new THREE.Object3D();
scene.add(flashTarget);
flashlight.target = flashTarget;
const eyeAdapt = new THREE.PointLight(0x7d8aa0, 1.1, 7, 1.7);
camera.add(eyeAdapt);

// ============================================================
//  PISTOLET 3D
// ============================================================
const gunRig = { recoil: 0, mag: 7, reserve: 7, magSize: 7, reloading: 0, flashTimer: 0 };
let gunGroup, gunSlide, gunFlash, gunFlashLight;

function buildPistol() {
  gunGroup = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.35, metalness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.7 });
  gunSlide = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.055, 0.24), metal);
  gunSlide.position.set(0, 0.035, -0.06);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.07, 10), metal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.035, -0.2);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.03, 0.2), dark);
  frame.position.set(0, -0.008, -0.05);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.11, 0.05), dark);
  grip.position.set(0, -0.06, 0.04);
  grip.rotation.x = 0.28;
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 6, 12, Math.PI), dark);
  guard.rotation.set(0, Math.PI / 2, Math.PI);
  guard.position.set(0, -0.028, -0.075);
  const sightF = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.014, 0.01), metal);
  sightF.position.set(0, 0.07, -0.165);
  const sightR = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.01), metal);
  sightR.position.set(0, 0.07, 0.035);
  const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.02, 0.015), metal);
  hammer.position.set(0, 0.055, 0.055);
  gunGroup.add(gunSlide, barrel, frame, grip, guard, sightF, sightR, hammer);
  gunFlash = glowSprite('rgba(255,220,120,1)', 0.3);
  gunFlash.position.set(0, 0.035, -0.25);
  gunFlash.visible = false;
  gunGroup.add(gunFlash);
  gunFlashLight = new THREE.PointLight(0xffcc77, 0, 7, 2);
  gunFlashLight.position.set(0, 0.06, -0.32);
  gunGroup.add(gunFlashLight);
  gunGroup.position.set(0.24, -0.22, -0.45);
  gunGroup.rotation.y = -0.06;
  camera.add(gunGroup);
}
buildPistol();

// ---- FUSIL À POMPE (trouvé dans une caisse) ----
let activeWeapon = 'pistol';
const shotgunRig = { owned: false, mag: 2, magSize: 2, reserve: 6, reloading: 0, cooldown: 0, recoil: 0, flashTimer: 0, pumped: false };
let shotgunGroup = null, shotgunFlash = null, shotgunFlashLight = null;
function buildShotgunView() {
  shotgunGroup = new THREE.Group();
  shotgunGroup.position.set(0.2, -0.24, -0.4);
  shotgunGroup.rotation.y = -0.04;
  shotgunGroup.visible = false;
  camera.add(shotgunGroup);
}
buildShotgunView();
function applyShotgunModel() {
  if (!shotgunGroup) return;
  while (shotgunGroup.children.length) shotgunGroup.remove(shotgunGroup.children[0]);
  let obj;
  if (gltfCache.shotgun) {
    obj = gltfCache.shotgun.scene.clone(true);
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    obj.scale.setScalar(0.62 / Math.max(size.x, size.y, size.z, 0.001));
    obj.rotation.y = Math.PI / 2; // canon +X natif → -Z (vers l'avant)
    obj.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(obj);
    const c2 = b2.getCenter(new THREE.Vector3());
    obj.position.sub(c2);
    obj.position.y += 0.06;
  } else {
    obj = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.4, metalness: 0.8 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x5a3d22, roughness: 0.8 });
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.56, 10), metal);
    barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.03, -0.2);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.46, 10), metal);
    tube.rotation.x = Math.PI / 2; tube.position.set(0, -0.01, -0.17);
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.075, 0.17), metal);
    receiver.position.set(0, 0, 0.02);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.095, 0.3), wood);
    stock.position.set(0, -0.025, 0.2); stock.rotation.x = 0.14;
    const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.15, 10), wood);
    pump.rotation.x = Math.PI / 2; pump.position.set(0, -0.01, -0.25);
    obj.add(barrel, tube, receiver, stock, pump);
  }
  obj.traverse(o => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
  shotgunGroup.add(obj);
  shotgunFlash = glowSprite('rgba(255,205,115,1)', 0.5);
  shotgunFlash.position.set(0, 0.04, -0.44);
  shotgunFlash.visible = false;
  shotgunGroup.add(shotgunFlash);
  shotgunFlashLight = new THREE.PointLight(0xffbb66, 0, 9, 2);
  shotgunFlashLight.position.set(0, 0.06, -0.52);
  shotgunGroup.add(shotgunFlashLight);
  shotgunGroup.visible = activeWeapon === 'shotgun' && shotgunRig.owned;
  // si la caisse a été construite avant le chargement du GLB, ajouter le fusil dedans maintenant
  if (typeof shotgunCrate !== 'undefined' && shotgunCrate && !shotgunCrate.opened) addCrateGun(shotgunCrate, null);
}
function switchWeapon() {
  if (!shotgunRig.owned) return;
  activeWeapon = activeWeapon === 'pistol' ? 'shotgun' : 'pistol';
  if (activeWeapon === 'pistol') playPistolClip('swap');
  if (gunGroup) gunGroup.visible = activeWeapon === 'pistol';
  if (shotgunGroup) shotgunGroup.visible = activeWeapon === 'shotgun';
  gunRig.reloading = 0; shotgunRig.reloading = 0;
  playNoise(0.05, 2100, 0.1, 'highpass');
  toast(activeWeapon === 'shotgun' ? 'FUSIL À POMPE' : 'PISTOLET', 1100);
  updateHUD();
}
function shootShotgun() {
  if (!shotgunRig.owned) return;
  if (shotgunRig.reloading > 0 || shotgunRig.cooldown > 0) return;
  if (shotgunRig.mag <= 0) {
    playNoise(0.05, 2200, 0.08, 'highpass');
    tryReload();
    return;
  }
  shotgunRig.mag--;
  shotgunRig.cooldown = 0.95;
  shotgunRig.pumped = false;
  shotgunRig.recoil = 1.6;
  shotgunRig.flashTimer = 0.09;
  camShake = 1.8;
  if (!playSample('gunshot', { vol: 0.95, rate: 0.5 })) playNoise(0.2, 500, 0.7);
  playNoise(0.5, 110, 0.45);
  ejectShell(true);
  emitNoise(player.x, player.z, 27);
  camera.getWorldDirection(_v3);
  let best = null, bestD = Infinity;
  for (const m of monsters) {
    if (!m.alive) continue;
    const chestY = m.type === 'crawler' ? 0.5 : 1.4;
    const to = new THREE.Vector3(m.x - camera.position.x, chestY - camera.position.y, m.z - camera.position.z);
    const d = to.length();
    if (d > 18) continue;
    to.normalize();
    if (to.dot(_v3) < Math.cos(0.3)) continue;
    if (!lineOfSight(player.x, player.z, m.x, m.z)) continue;
    if (d < bestD) { bestD = d; best = m; }
  }
  if (best) hitShotgun(best);
  updateHUD();
}
function hitShotgun(m) {
  const kd = Math.hypot(m.x - player.x, m.z - player.z) || 1;
  m.x += (m.x - player.x) / kd * 1.6;
  m.z += (m.z - player.z) / kd * 1.6;
  m.path = [];
  playNoise(0.4, 140, 0.35);
  if (m.type === 'vestige') {
    m.stun = 3.6;
    toast('COUP DE POMPE — il recule en hurlant !', 2500);
  } else if (m.type === 'effroi') {
    m.hp -= 2;
    if (m.hp <= 0) {
      m.alive = false;
      m.respawn = 0;
      scene.remove(m.model.group);
      playSample('scream', { vol: 0.45, rate: 0.5, once: true });
      playNoise(0.6, 2600, 0.25, 'highpass');
      toast("L'EFFROI EST PULVÉRISÉ — le visage pâle ne reviendra pas.", 3500);
    } else { m.stun = 1.2; playNoise(0.35, 2400, 0.18, 'highpass'); toast(`L'Effroi recule en pièce — encore ${m.hp} cartouche${m.hp > 1 ? 's' : ''}.`, 1400); }
  } else {
    m.hp -= 2;
    if (m.hp <= 0) {
      m.alive = false;
      m.respawn = 0;
      scene.remove(m.model.group);
      if (m.type === 'watcher') { squeal(); playSample('scream', { vol: 0.4, rate: 0.6, once: true }); toast('La créature s\'effondre — elle ne se relèvera pas.', 3000); }
      else { squeal(); toast('Le rampant est pulvérisé. Pour de bon.', 2500); }
    } else { m.stun = 1.6; squeal(); }
  }
}
function updateShotgun(dt) {
  shotgunRig.cooldown = Math.max(0, shotgunRig.cooldown - dt);
  shotgunRig.recoil *= Math.exp(-dt * 9);
  if (shotgunRig.flashTimer > 0) {
    shotgunRig.flashTimer -= dt;
    if (shotgunFlash) shotgunFlash.visible = true;
    if (shotgunFlashLight) shotgunFlashLight.intensity = 45;
  } else {
    if (shotgunFlash) shotgunFlash.visible = false;
    if (shotgunFlashLight) shotgunFlashLight.intensity = 0;
  }
  // action de pompage juste après le tir
  if (!shotgunRig.pumped && shotgunRig.cooldown < 0.6 && shotgunRig.cooldown > 0.2) {
    shotgunRig.pumped = true;
    playNoise(0.07, 1600, 0.12);
    setTimeout(() => playNoise(0.07, 1050, 0.12), 150);
  }
  if (shotgunRig.reloading <= 0 && shotgunRig.mag <= 0 && shotgunRig.reserve > 0) tryReload();
  if (shotgunRig.reloading > 0) {
    shotgunRig.reloading -= dt;
    if (shotgunRig.reloading <= 0) {
      const need = shotgunRig.magSize - shotgunRig.mag;
      const take = Math.min(need, shotgunRig.reserve);
      shotgunRig.mag += take; shotgunRig.reserve -= take;
      playNoise(0.06, 950, 0.14);
      updateHUD();
    }
  }
  if (shotgunGroup) {
    const sway = Math.sin(bobT) * 0.006;
    shotgunGroup.position.set(
      0.2 + sway,
      -0.24 + Math.abs(Math.sin(bobT)) * 0.008 - (shotgunRig.reloading > 0 ? 0.2 : 0),
      -0.4 + shotgunRig.recoil * 0.09
    );
    shotgunGroup.rotation.x = shotgunRig.recoil * 0.3;
  }
}

const _v3 = new THREE.Vector3();
function shoot() {
  if (!running || !player.alive || player.won || uiPaused() || player.hidden) return;
  if (activeWeapon === 'shotgun') { shootShotgun(); return; }
  if (gunRig.reloading > 0) return;
  if (gunRig.mag <= 0) {
    playNoise(0.05, 2500, 0.08, 'highpass');
    playPistolClip('empty');
    tryReload();
    return;
  }
  gunRig.mag--;
  gunRig.recoil = 1;
  gunRig.flashTimer = 0.06;
  camShake = 1;
  playPistolClip('fire');
  gunshotSound();
  ejectShell();
  emitNoise(player.x, player.z, 22);
  camera.getWorldDirection(_v3);
  let best = null, bestD = Infinity;
  for (const m of monsters) {
    if (!m.alive) continue;
    const chestY = m.type === 'crawler' ? 0.5 : 1.4;
    const to = new THREE.Vector3(m.x - camera.position.x, chestY - camera.position.y, m.z - camera.position.z);
    const d = to.length();
    if (d > 30) continue;
    to.normalize();
    if (to.dot(_v3) < Math.cos(0.11)) continue;
    if (!lineOfSight(player.x, player.z, m.x, m.z)) continue;
    if (d < bestD) { bestD = d; best = m; }
  }
  if (best) hitMonster(best);
  updateHUD();
}
function hitMonster(m) {
  const kd = Math.hypot(m.x - player.x, m.z - player.z) || 1;
  m.x += (m.x - player.x) / kd * 0.5;
  m.z += (m.z - player.z) / kd * 0.5;
  m.path = [];
  if (m.type === 'vestige') {
    m.stun = 2.6;
    playNoise(0.4, 150, 0.3);
    toast('Les balles le font reculer... quelques secondes à peine.', 2500);
  } else if (m.type === 'effroi') {
    m.hp--;
    if (m.hp <= 0) {
      m.alive = false;
      m.respawn = 0;
      scene.remove(m.model.group);
      playSample('scream', { vol: 0.45, rate: 0.5, once: true });
      playNoise(0.6, 2600, 0.25, 'highpass');
      toast("L'EFFROI S'EFFONDRE — le visage pâle ne reviendra pas.", 3500);
    } else {
      m.stun = 0.9;
      playNoise(0.3, 2400, 0.16, 'highpass');
      toast(`L'Effroi recule — encore ${m.hp} balle${m.hp > 1 ? 's' : ''}.`, 1400);
    }
  } else {
    m.hp--;
    if (m.hp <= 0) {
      m.alive = false;
      m.respawn = 0;
      scene.remove(m.model.group);
      if (m.type === 'watcher') { squeal(); playSample('scream', { vol: 0.4, rate: 0.6, once: true }); toast('La créature s\'effondre — elle ne se relèvera pas.', 3000); }
      else { squeal(); toast('Le rampant s\'effondre. Pour de bon.', 2500); }
    } else {
      m.stun = 1.2;
      squeal();
    }
  }
}
function tryReload() {
  if (activeWeapon === 'shotgun') {
    if (!shotgunRig.owned || shotgunRig.reloading > 0 || shotgunRig.mag >= shotgunRig.magSize || shotgunRig.reserve <= 0) return;
    shotgunRig.reloading = 2.6;
    playNoise(0.08, 1200, 0.12);
    setTimeout(() => playNoise(0.07, 850, 0.1), 1300);
    return;
  }
  if (gunRig.reloading > 0 || gunRig.mag >= gunRig.magSize || gunRig.reserve <= 0) return;
  gunRig.reloading = 1.7;
  const dur = playPistolClip('reload');
  if (dur > 0 && pistolActions) {
    // synchronise l'animation de rechargement (2.29 s natives) sur la durée du jeu (1.7 s)
    const name = Object.keys(pistolActions).find(n => /herladen|reload/i.test(n));
    if (name) pistolActions[name].timeScale = dur / 1.7;
  }
  playSample('reload', { vol: 0.45 });
  playNoise(0.08, 1800, 0.12, 'highpass');
  setTimeout(() => playNoise(0.07, 2400, 0.1, 'highpass'), 850);
}
function updateGun(dt) {
  if (pistolMixer) {
    if (pistolOneShot > 0) {
      pistolOneShot -= dt;
      if (pistolOneShot <= 0) playPistolClip('idle');
    }
    pistolMixer.update(dt);
  }
  if (gunRig.reloading <= 0 && gunRig.mag <= 0 && gunRig.reserve > 0) tryReload();
  gunRig.recoil *= Math.exp(-dt * 11);
  if (gunRig.flashTimer > 0) {
    gunRig.flashTimer -= dt;
    gunFlash.visible = true;
    gunFlashLight.intensity = 30;
  } else { gunFlash.visible = false; gunFlashLight.intensity = 0; }
  if (gunRig.reloading > 0) {
    gunRig.reloading -= dt;
    if (gunRig.reloading <= 0) {
      const need = gunRig.magSize - gunRig.mag;
      const take = Math.min(need, gunRig.reserve);
      gunRig.mag += take; gunRig.reserve -= take;
      playNoise(0.06, 1400, 0.14, 'highpass');
      updateHUD();
    }
  }
  const sway = Math.sin(bobT) * 0.006;
  gunGroup.position.set(
    0.24 + sway,
    -0.22 + Math.abs(Math.sin(bobT)) * 0.008 - (gunRig.reloading > 0 ? 0.18 : 0),
    -0.45 + gunRig.recoil * 0.07
  );
  const rl = gunRig.reloading > 0 ? Math.sin((1.7 - gunRig.reloading) / 1.7 * Math.PI) : 0;
  gunGroup.rotation.x = gunRig.recoil * 0.22 - rl * 0.55;
  if (gunSlide) gunSlide.position.z = -0.06 + gunRig.recoil * 0.05;
}

// douilles éjectées + fumée de bouche
const shells = [];
const shellGeo = new THREE.CylinderGeometry(0.008, 0.0095, 0.032, 6);
const shellMat = new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 0.9, roughness: 0.3 });
for (let i = 0; i < 10; i++) {
  const s = new THREE.Mesh(shellGeo, shellMat);
  s.visible = false; scene.add(s);
  shells.push({ mesh: s, life: 0, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0 });
}
const smokes = [];
for (let i = 0; i < 5; i++) {
  const sp = glowSprite('rgba(150,140,125,0.55)', 0.14);
  sp.visible = false; scene.add(sp);
  smokes.push({ sp, life: 0, vy: 0 });
}
const _right = new THREE.Vector3();
function ejectShell(isShell) {
  const s = shells.find(x => x.life <= 0) || shells[0];
  camera.getWorldDirection(_v3);
  _right.crossVectors(_v3, camera.up).normalize();
  s.mesh.position.copy(camera.position).addScaledVector(_right, 0.24).addScaledVector(_v3, 0.3);
  s.mesh.position.y -= 0.15;
  if (isShell) s.mesh.scale.set(1.5, 1.35, 1.5); else s.mesh.scale.set(1, 1, 1);
  s.vx = _right.x * 1.7 + (Math.random() - 0.5) * 0.6;
  s.vy = 1.7 + Math.random();
  s.vz = _right.z * 1.7 + (Math.random() - 0.5) * 0.6;
  s.rx = (Math.random() - 0.5) * 18; s.rz = (Math.random() - 0.5) * 18;
  s.life = 1.6;
  s.mesh.visible = true;
  setTimeout(() => { playNoise(0.06, 4200, 0.05, 'highpass'); }, 320);
  const sm = smokes.find(x => x.life <= 0);
  if (sm) {
    sm.sp.position.copy(camera.position).addScaledVector(_v3, 0.55);
    sm.sp.position.y -= 0.18;
    sm.sp.material.opacity = 0.5;
    sm.sp.scale.set(0.12, 0.12, 1);
    sm.life = 0.7; sm.vy = 0.55;
    sm.sp.visible = true;
  }
}

// ============================================================
//  MONSTRES
// ============================================================
// ---- L'EFFROI (v15) : silhouette démesurée, noire, visage pâle SANS traits ----
function buildEffroiModel() {
  const g = new THREE.Group();
  const black = new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.96 });
  const pale = new THREE.MeshStandardMaterial({ color: 0xd9d5c6, roughness: 0.72, emissive: 0x6b675a, emissiveIntensity: 0.85 });
  const jambes = new THREE.Group();
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 1.15, 6), black);
    leg.position.set(side * 0.13, 0.575, 0);
    jambes.add(leg);
  }
  g.add(jambes);
  const torse = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 0.95, 8), black);
  torse.position.y = 1.6;
  g.add(torse);
  const epaules = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.24), black);
  epaules.position.y = 2.02;
  g.add(epaules);
  // bras démesurés, presque jusqu'aux genoux
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 1.6, 6), black);
    arm.position.set(side * 0.34, 1.28, 0);
    arm.rotation.z = side * 0.07;
    g.add(arm);
    const main = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.26, 0.06), black);
    main.position.set(side * 0.385, 0.42, 0);
    g.add(main);
  }
  const cou = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.14, 6), black);
  cou.position.y = 2.14;
  g.add(cou);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 12), pale);
  head.scale.set(0.82, 1.28, 0.88);
  head.position.y = 2.32;
  g.add(head);
  // le visage pâle luie faiblement dans le noir (lisible mais glacé)
  const faceGlow = glowSprite('rgba(225,220,205,1)', 0.55);
  faceGlow.position.y = 2.32;
  g.add(faceGlow);
  g.traverse(o => { o.castShadow = true; });
  return { group: g, obj: g, mixer: null, actions: {}, gltf: false, current: null, phase: Math.random() * 6, faceGlow };
}
function buildVestigeModel() {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0x1d1a17, roughness: 0.85 });
  const skinPale = new THREE.MeshStandardMaterial({ color: 0x8f8578, roughness: 0.7 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.75, 4, 10), skin);
  torso.position.y = 1.45; torso.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), skin);
  head.position.y = 2.12; head.scale.set(1, 1.25, 0.9); head.castShadow = true;
  const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 8), skinPale);
  jaw.position.set(0, 2.0, -0.14); jaw.rotation.x = Math.PI;
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff2211, emissiveIntensity: 3.2 });
  const eyeGeo = new THREE.SphereGeometry(0.045, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat); eyeL.position.set(-0.09, 2.16, -0.17);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat); eyeR.position.set(0.09, 2.16, -0.17);
  const eyeGlow = glowSprite('rgba(255,40,20,1)', 0.7);
  eyeGlow.position.y = 2.16;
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
  g.add(torso, head, jaw, eyeL, eyeR, eyeGlow, armL, armR, legL, legR);
  return { group: g, type: 'vestige', armL, armR, legL, legR, head, torso, jaw };
}

function buildCrawlerModel() {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0x6e6257, roughness: 0.75 });
  const skinPale = new THREE.MeshStandardMaterial({ color: 0x9a8f7f, roughness: 0.7 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.7, 4, 10), skin);
  body.rotation.x = Math.PI / 2;
  body.position.y = 0.55;
  body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), skinPale);
  head.position.set(0, 0.62, -0.62);
  head.scale.set(1.1, 0.8, 1.2);
  head.castShadow = true;
  const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.26, 8), skin);
  jaw.position.set(0, 0.52, -0.78); jaw.rotation.x = Math.PI;
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffaa11, emissiveIntensity: 2.8 });
  const eyeGeo = new THREE.SphereGeometry(0.035, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat); eyeL.position.set(-0.07, 0.68, -0.72);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat); eyeR.position.set(0.07, 0.68, -0.72);
  const eyeGlow = glowSprite('rgba(255,170,30,1)', 0.5);
  eyeGlow.position.set(0, 0.68, -0.74);
  g.add(body, head, jaw, eyeL, eyeR, eyeGlow);
  function climb(side, front) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.28, 0.55, front ? -0.38 : 0.38);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.55, 3, 8), skin);
    leg.position.y = -0.3;
    leg.castShadow = true;
    pivot.add(leg);
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 6), skinPale);
    claw.position.y = -0.62; claw.rotation.x = Math.PI;
    pivot.add(claw);
    g.add(pivot);
    return pivot;
  }
  const legs = [climb(-1, true), climb(1, true), climb(-1, false), climb(1, false)];
  return { group: g, type: 'crawler', legs, head, body };
}

// ============================================================
//  MODÈLES 3D (GLB — vrais modèles riggés et animés)
// ============================================================
let MODEL_LOADER = null, MODEL_SKCLONE = null;
const gltfCache = {};
let modelsPromise = null, pistolApplied = false;
const MODEL_FILES = {
  vestige2: [
    'models/vestige-rigged.glb',
    'https://raw.githubusercontent.com/macraggeprint/macraggeprint-eldoria/vibe/asile-horror-3d-1f3f11/asile-nuit-13/models/vestige-rigged.glb',
    'models/vestige-pixabay.glb',
  ],
  veilleur2: [
    'models/veilleur2.glb',
    'https://raw.githubusercontent.com/macraggeprint/macraggeprint-eldoria/vibe/asile-horror-3d-1f3f11/asile-nuit-13/models/veilleur2.glb',
    'https://raw.githubusercontent.com/oosawak/cc0-monsters/HEAD/files/converted/forest-monster/forest-monster-final.glb',
  ],
  vestige: [
    'models/CesiumMan.glb',
    'https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Models@main/2.0/CesiumMan/glTF-Binary/CesiumMan.glb',
    'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models/main/2.0/CesiumMan/glTF-Binary/CesiumMan.glb',
  ],
  crawler: [
    'models/Fox.glb',
    'https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Models@main/2.0/Fox/glTF-Binary/Fox.glb',
    'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models/main/2.0/Fox/glTF-Binary/Fox.glb',
  ],
  lantern: [
    'models/lantern.glb',
    'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Lantern/glTF-Binary/Lantern.glb',
  ],
  chair: [
    'models/chair.glb',
    'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/SheenChair/glTF-Binary/SheenChair.glb',
  ],
  debris: [
    'models/debris-chunks.glb',
    'https://raw.githubusercontent.com/macraggeprint/macraggeprint-eldoria/vibe/asile-horror-3d-1f3f11/asile-nuit-13/models/debris-chunks.glb',
  ],
  wallbreach: [
    'models/wall-breach.glb',
    'https://raw.githubusercontent.com/macraggeprint/macraggeprint-eldoria/vibe/asile-horror-3d-1f3f11/asile-nuit-13/models/wall-breach.glb',
  ],
  ammocrate: [
    'models/ammo-crate.glb',
    'https://raw.githubusercontent.com/macraggeprint/macraggeprint-eldoria/vibe/asile-horror-3d-1f3f11/asile-nuit-13/models/ammo-crate.glb',
  ],
  pistol: [
    'models/m1911-pistol.glb',
    'https://raw.githubusercontent.com/macraggeprint/macraggeprint-eldoria/vibe/asile-horror-3d-1f3f11/asile-nuit-13/models/m1911-pistol.glb',
    'models/Pistol.glb',
    'https://raw.githubusercontent.com/devloglogan/MultiplayerFPSTutorial/main/models/Pistol.glb',
  ],
  shotgun: [
    'models/q-guns50-shotgun-1.glb',
    'https://raw.githubusercontent.com/macraggeprint/macraggeprint-eldoria/vibe/asile-horror-3d-1f3f11/asile-nuit-13/models/q-guns50-shotgun-1.glb',
    'https://raw.githubusercontent.com/Touhid-HZ/shooter-asset-library/main/assets/weapons/q-guns50-shotgun-1.glb',
  ],
};
function loadGLBChain(urls) {
  return new Promise(resolve => {
    let i = 0;
    const next = () => {
      if (i >= urls.length || !MODEL_LOADER) return resolve(null);
      MODEL_LOADER.load(urls[i++], g => resolve(g), undefined, next);
    };
    next();
  });
}
function preloadModels() {
  if (modelsPromise) return modelsPromise;
  modelsPromise = (async () => {
    try {
      const [{ GLTFLoader }, { clone: skClone }] = await Promise.all([
        import(__EMB.gltfloader || 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js'),
        import(__EMB.skeletonutils || 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/utils/SkeletonUtils.js'),
      ]);
      MODEL_LOADER = new GLTFLoader();
      MODEL_SKCLONE = skClone;
      const EMBED = (typeof window !== 'undefined' && window.__EMBED__) || {};
      for (const k of Object.keys(MODEL_FILES)) gltfCache[k] = await loadGLBChain([EMBED[k], ...MODEL_FILES[k]].filter(Boolean));
    } catch (err) { for (const k of Object.keys(MODEL_FILES)) gltfCache[k] = null; }
    applyPistolModel();
    applyShotgunModel();
    // les props GLB réalistes peuvent arriver après le build du niveau — on les (re)place
    if (realPropsGroup) buildRealisticProps();
    return gltfCache;
  })();
  return modelsPromise;
}
function ensureModels(ms = 7000) {
  return Promise.race([preloadModels(), new Promise(res => setTimeout(res, ms))]);
}
function instantiateModel(type, opts) {
  const src = gltfCache[type];
  if (!src || !MODEL_SKCLONE) return null;
  const obj = MODEL_SKCLONE(src.scene);
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const s = opts.height !== undefined ? opts.height / Math.max(size.y, 0.01) : opts.length / Math.max(size.x, size.z, 0.01);
  obj.scale.setScalar(s);
  obj.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(obj);
  const c2 = b2.getCenter(new THREE.Vector3());
  obj.position.x -= c2.x; obj.position.z -= c2.z; obj.position.y -= b2.min.y;
  if (opts.rotY) obj.rotation.y += opts.rotY;
  const tint = new THREE.Color(opts.tint);
  obj.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true;
      o.material = o.material.clone();
      // un matériau 100 % métallique sans environment map rend NOIR sous une lampe — dé-métalliser
      if (o.material.isMeshStandardMaterial && o.material.metalness > 0.6) {
        o.material.metalness = 0.3;
        o.material.roughness = Math.max(o.material.roughness, 0.55);
      }
      o.material.color.multiply(tint);
      if (opts.emissive && o.material.isMeshStandardMaterial) { o.material.emissive.set(opts.emissive); o.material.emissiveIntensity = 0.5; }
    }
  });
  const group = new THREE.Group();
  group.add(obj);
  group.updateMatrixWorld(true);
  if (opts.eyes) {
    const b3 = new THREE.Box3().setFromObject(group);
    const glow = glowSprite(opts.eyesColor, type === 'crawler' ? 0.34 : (opts.eyeScale || 0.45));
    glow.position.set(0, b3.max.y * (type === 'crawler' ? 0.88 : 0.93), b3.max.z * (opts.eyeFront === -1 ? -0.85 : 0.85));
    group.add(glow);
    if (opts.eyeLight) {
      const el = new THREE.PointLight(0xff2a1a, 0.6, 5.5, 2);
      el.position.copy(glow.position);
      group.add(el);
    }
  }
  const mixer = new THREE.AnimationMixer(obj);
  const actions = {};
  for (const clip of src.animations) actions[clip.name] = mixer.clipAction(clip);
  // v16 : collecter les os (modèles riggés) pour l'animation procédurale
  const bones = {};
  obj.traverse(o => { if (o.isBone && o.name) bones[o.name] = o; });
  return { group, mixer, actions, obj, gltf: true, current: null, phase: Math.random() * 6, bones };
}
function buildMonsterModel(type) {
  let m = null;
  if (type === 'vestige') {
    m = instantiateModel('vestige2', { height: 1.95, rotY: 0, tint: 0xffffff, emissive: 0x191512, eyes: true, eyesColor: 'rgba(255,40,20,1)', eyeFront: 1, eyeScale: 0.62, eyeLight: true })
      || instantiateModel('vestige', { height: 1.95, tint: 0x8f867c, emissive: 0x191512, eyes: true, eyesColor: 'rgba(255,40,20,1)', eyeFront: 1, eyeScale: 0.62, eyeLight: true });
  } else if (type === 'watcher') {
    // v15 : nouveau modèle — créature voûtée massive (CC0), peau d'écorce sombre, yeux rouge braise
    m = instantiateModel('veilleur2', { height: 2.15, tint: 0x4a3f36, emissive: 0x0d0a08, eyes: true, eyesColor: 'rgba(255,36,18,1)', eyeFront: 1, eyeScale: 0.5, eyeLight: true })
      || instantiateModel('vestige', { height: 2.0, tint: 0x3a332c, emissive: 0x0d0a08, eyes: true, eyesColor: 'rgba(255,36,18,1)', eyeFront: 1, eyeScale: 0.5, eyeLight: true });
  } else if (type === 'effroi') {
    // v15 : l'Effroi a son propre modèle procédural (silhouette noire, visage pâle) — ne PAS utiliser le crawler
    return buildEffroiModel();
  } else {
    m = instantiateModel('crawler', { length: 1.35, tint: 0x2b2624, eyes: true, eyesColor: 'rgba(255,170,30,1)', eyeFront: 1 });
  }
  if (m) return m;
  return type === 'vestige' ? buildVestigeModel() : buildCrawlerModel();
}
// v16 : le Vestige articulé — squelette 17 os greffé sur le mesh Pixabay
function updateVestigeBones(m, spd, dt) {
  const B = m.model.bones; if (!B || !B.Hips) return;
  const amp = Math.min(1, spd / 2.2);
  m.model.bonePhase = (m.model.bonePhase || 0) + dt * (1.6 + spd * 2.6) * (0.35 + amp * 0.65);
  const ph = m.model.bonePhase, s = Math.sin(ph);
  const walk = 0.22 + amp * 0.85;
  if (B.LeftUpLeg) B.LeftUpLeg.rotation.x = s * 0.5 * walk;
  if (B.RightUpLeg) B.RightUpLeg.rotation.x = -s * 0.5 * walk;
  if (B.LeftLeg) B.LeftLeg.rotation.x = Math.max(0, -s) * 0.55 * walk;
  if (B.RightLeg) B.RightLeg.rotation.x = Math.max(0, s) * 0.55 * walk;
  if (B.Spine) B.Spine.rotation.x = 0.14 + Math.abs(s) * 0.05 * amp;
  if (B.Chest) B.Chest.rotation.y = s * 0.08 * amp;
  if (B.Head) B.Head.rotation.y = -s * 0.1 * amp;
  const chase = m.state === 'chase';
  const swing = chase ? Math.sin(ph * 2.2) * 0.55 : s * 0.22 * amp;
  const lift = chase ? 1.75 : 1.15 + 0.15 * amp;
  if (B.LeftArm) B.LeftArm.rotation.set(0, -lift - swing, -0.25);
  if (B.RightArm) B.RightArm.rotation.set(0, lift + swing, 0.25);
  if (B.LeftForeArm) B.LeftForeArm.rotation.y = -0.25 - (chase ? 0.3 : 0.1);
  if (B.RightForeArm) B.RightForeArm.rotation.y = 0.25 + (chase ? 0.3 : 0.1);
  if (B.LeftHand) B.LeftHand.rotation.z = Math.sin(ph * 3.1) * 0.15;
  if (B.RightHand) B.RightHand.rotation.z = Math.cos(ph * 2.7) * 0.15;
  m.model.group.position.y = Math.abs(Math.sin(ph)) * 0.05 * amp;
}
function updateMonsterAnim(m, spd, dt) {
  const clips = Object.keys(m.model.actions);
  if (m.model.bones && m.model.bones.Hips && !clips.length) { updateVestigeBones(m, spd, dt); m.model.mixer.update(dt); return; }
  if (!clips.length) {
    // Marche procédurale : chancellement latéral + torsion + inclinaison avant + oscillation verticale
    const amp = Math.min(1, spd / 2.6);
    m.model.phase += dt * (2.4 + spd * 2.6);
    const ph = m.model.phase;
    if (m.model.obj) {
      m.model.obj.rotation.z = Math.sin(ph) * 0.09 * (0.35 + amp);
      m.model.obj.rotation.x = (m.state === 'chase' ? 0.22 : 0.06) * (0.5 + amp) + Math.sin(ph * 2) * 0.03 * amp;
      m.model.obj.rotation.y = Math.sin(ph * 0.5) * 0.1 * amp;
      m.model.obj.position.x = Math.sin(ph) * 0.055 * amp;
    }
    m.model.group.position.y = Math.abs(Math.sin(ph)) * 0.09 * amp;
    m.model.mixer.update(dt);
    return;
  }
  const runClip = clips.find(c => /run/i.test(c)) || clips[0];
  const walkClip = clips.find(c => /walk/i.test(c)) || runClip;
  const idleClip = clips.find(c => /survey|idle/i.test(c)) || walkClip;
  const want = m.state === 'chase' ? runClip : (spd > 0.1 ? walkClip : idleClip);
  if (m.model.current !== want) {
    if (m.model.current && m.model.actions[m.model.current]) m.model.actions[m.model.current].fadeOut(0.25);
    m.model.actions[want].reset().fadeIn(0.25).play();
    m.model.current = want;
  }
  m.model.actions[m.model.current].timeScale = m.state === 'chase' ? 1.7 : (spd > 0.1 ? 1.15 : 0.7);
  m.model.mixer.update(dt);
}

// ---- L'EFFROI (v15) : n'avance QUE quand tu ne le regardes pas. 4 balles / 2 cartouches. ----
function updateEffroiAI(m, dt, dist) {
  const seen = playerSees(m);
  m.frozen = seen;
  if (!player.hidden) { m.hiddenT = 0; m.lastKnown = { x: player.x, z: player.z }; }
  else m.hiddenT = (m.hiddenT || 0) + dt;
  let spd = 0;
  if (seen && !player.hidden) {
    // FIGÉ tant que tu le fixes — comme une statue. Trop longtemps : il disparaît.
    m.freezeT = (m.freezeT || 0) + dt;
    const targetRot = Math.atan2(player.x - m.x, player.z - m.z) + (m.model.gltf ? 0 : Math.PI);
    let dr = targetRot - m.model.group.rotation.y;
    while (dr > Math.PI) dr -= Math.PI * 2;
    while (dr < -Math.PI) dr += Math.PI * 2;
    m.model.group.rotation.y += dr * Math.min(1, dt * 3);
    if (m.freezeT > 6) {
      m.freezeT = 0;
      if (teleportMonsterFar(m, 14)) {
        playNoise(0.5, 2600, 0.22, 'highpass');
        toast('Il a DISPARU...', 1800);
      }
    }
  } else {
    m.freezeT = 0;
    // il AVANCE vers toi dès que tu détournes les yeux — et il sait toujours où tu es
    m.pathTimer = (m.pathTimer || 0) - dt;
    if (m.pathTimer <= 0 || !m.path.length) {
      const p = bfsPath(worldToCellX(m.x), worldToCellZ(m.z), worldToCellX(player.x), worldToCellZ(player.z), false);
      if (p) m.path = p;
      m.pathTimer = 0.5;
    }
    let mvx = 0, mvz = 0;
    if (m.path.length) {
      const wp = m.path[0];
      const wdx = wp.x - m.x, wdz = wp.z - m.z, wd = Math.hypot(wdx, wdz);
      if (wd < 0.35) m.path.shift();
      else { mvx = wdx / wd; mvz = wdz / wd; }
    } else if (dist > 0.001) {
      const ddx = player.x - m.x, ddz = player.z - m.z, dd = Math.hypot(ddx, ddz) || 1;
      if (dd > 0.35) { mvx = ddx / dd; mvz = ddz / dd; }
    }
    spd = Math.hypot(mvx, mvz) * m.chaseSpeed;
    const mBlocked = (x, z) => { const c = worldToCellX(x), r = worldToCellZ(z); return isSolidCell(c, r) || isCrawlCell(c, r) || isLockedRoomCell(c, r) || isSafeCell(c, r); };
    const nx = m.x + mvx * m.chaseSpeed * dt, nz = m.z + mvz * m.chaseSpeed * dt;
    if (!(mvx || mvz) || !mBlocked(nx, m.z)) m.x = nx;
    if (!(mvx || mvz) || !mBlocked(m.x, nz)) m.z = nz;
    if (wardrobes.length && (mvx || mvz)) {
      const ox = m.x, oz = m.z;
      ({ x: m.x, z: m.z } = resolveWardrobes(m.x, m.z, 0.42));
      if (mBlocked(m.x, m.z)) { m.x = ox; m.z = oz; }
    }
    monsterStuckCheck(m, dt);
    if (mvx || mvz) {
      const targetRot = Math.atan2(mvx, mvz) + (m.model.gltf ? 0 : Math.PI);
      let dr = targetRot - m.model.group.rotation.y;
      while (dr > Math.PI) dr -= Math.PI * 2;
      while (dr < -Math.PI) dr += Math.PI * 2;
      m.model.group.rotation.y += dr * Math.min(1, dt * 8);
    }
    m.stepAcc = (m.stepAcc || 0) + spd * dt;
    if (m.stepAcc > 1.15) {
      m.stepAcc = 0;
      const v = Math.max(0, 0.5 - dist * 0.018);
      if (v > 0.01) monsterStep(v);
    }
    // il se rapproche brusquement quand il est loin et invisible (crépitement statique)
    m.tpT = (m.tpT === undefined ? 6 + Math.random() * 4 : m.tpT) - dt;
    if (m.tpT <= 0 && dist > 18 && !seen && !player.hidden) {
      m.tpT = 7 + Math.random() * 5;
      if (teleportMonsterCloser(m, 8, 12)) playNoise(0.4, 2800, 0.18, 'highpass');
    }
  }
  // animation propre : statue immobile / chancellement lent en marche
  if (m.model.obj) {
    if (spd > 0.05) {
      m.model.phase += dt * (1.7 + spd * 1.1);
      const ph = m.model.phase, amp = Math.min(1, spd / 3);
      m.model.obj.rotation.z = Math.sin(ph) * 0.05 * amp;
      m.model.obj.rotation.x = 0.09 + Math.sin(ph * 2) * 0.025 * amp;
      m.model.group.position.y = Math.abs(Math.sin(ph)) * 0.06 * amp;
    } else {
      m.model.obj.rotation.z *= Math.max(0, 1 - dt * 6);
      m.model.obj.rotation.x *= Math.max(0, 1 - dt * 6);
      m.model.group.position.y = 0;
    }
  }
  m.model.group.position.x = m.x;
  m.model.group.position.z = m.z;
  // crépitement statique quand il est proche
  m.stT = (m.stT === undefined ? 3 : m.stT) - dt;
  if (m.stT <= 0 && dist < 12) {
    m.stT = 2.5 + Math.random() * 3;
    playNoise(0.12, 2400, Math.max(0.03, 0.16 - dist * 0.012), 'highpass');
  }
  if (dist < m.catchDist && player.alive && scareTimer <= 0 && !player.hidden) {
    killer = m;
    die();
  }
  return dist;
}
// ---- LE VEILLEUR : v15 INVERSÉ — il ne bouge QUE quand tu le regardes ----
function playerSees(m) {
  if (player.hidden) return false;
  const dx = m.x - camera.position.x, dz = m.z - camera.position.z;
  const d = Math.hypot(dx, dz);
  if (d > 30) return false;
  camera.getWorldDirection(_v3);
  const dot = (_v3.x * dx + _v3.z * dz) / (d || 1);
  if (dot < 0.72) return false; // cône de vision ~44°
  return lineOfSight(player.x, player.z, m.x, m.z);
}
// --- v15 : téléportation des monstres (anti-camping ultime + anti-blocage + Effroi) ---
function monsterValidCell(s) {
  return s.ch === '.' && !isBarricadeCell(s.c, s.r) && !isCrawlCell(s.c, s.r) && !isDoorCell(s.c, s.r) && !isLockedRoomCell(s.c, s.r) && !isSafeCell(s.c, s.r);
}
function teleportMonsterFar(m, minD = 12) {
  if (playerSees(m)) return false; // jamais sous tes yeux
  const pc = worldToCellX(player.x), pr = worldToCellZ(player.z);
  let best = null, bestD = -1;
  for (let i = 0; i < 140; i++) {
    const s = floorCells[Math.floor(Math.random() * floorCells.length)];
    if (!monsterValidCell(s)) continue;
    const d = Math.abs(s.c - pc) + Math.abs(s.r - pr);
    if (d < minD || d <= bestD) continue;
    if (!bfsPath(s.c, s.r, pc, pr, false)) continue; // d'où il peut encore te chasser
    bestD = d; best = s;
  }
  if (!best) return false;
  m.x = cellCenterX(best.c); m.z = cellCenterZ(best.r);
  m.px = m.x; m.pz = m.z; m.path = []; m.pathTimer = 0;
  m.state = 'patrol'; m.lastKnown = null; m.loseTimer = 0;
  m.stuckN = 0; m.stuckT = 0; m.campT = 0;
  return true;
}
function teleportMonsterCloser(m, lo = 8, hi = 12) {
  if (playerSees(m)) return false;
  const pc = worldToCellX(player.x), pr = worldToCellZ(player.z);
  const cands = [];
  for (let i = 0; i < 140; i++) {
    const s = floorCells[Math.floor(Math.random() * floorCells.length)];
    if (!monsterValidCell(s)) continue;
    const d = Math.abs(s.c - pc) + Math.abs(s.r - pr);
    if (d < lo || d > hi) continue;
    if (!bfsPath(s.c, s.r, pc, pr, false)) continue;
    cands.push(s);
  }
  if (!cands.length) return false;
  const best = cands[Math.floor(Math.random() * cands.length)];
  m.x = cellCenterX(best.c); m.z = cellCenterZ(best.r);
  m.px = m.x; m.pz = m.z; m.path = []; m.pathTimer = 0;
  return true;
}
// --- anti-blocage v2 (v14b) : immobile de 0,6 m en 2 s -> nouvelle cible ; vraiment coincé (ex. poche scellée) -> téléporté LOIN, dans une zone d'où le joueur est atteignable ---
function monsterStuckCheck(m, dt) {
  if (m.px === undefined) { m.px = m.x; m.pz = m.z; m.stuckT = 0; m.stuckN = 0; return; }
  if (Math.hypot(m.x - m.px, m.z - m.pz) > 0.6) { m.px = m.x; m.pz = m.z; m.stuckT = 0; m.stuckN = 0; return; }
  if (m.frozen || m.state === 'search') { m.stuckT = 0; return; } // immobilité légitime (regard / fouille)
  m.stuckT += dt;
  if (m.stuckT > 2) {
    m.stuckT = 0; m.stuckN++;
    m.path = []; m.pathTimer = 0;
    if (m.wanderT !== undefined) m.wanderT = -1;
    if (m.stuckN >= 1 && !playerSees(m)) {
      if (teleportMonsterFar(m, 12)) playNoise(0.3, 120, 0.2);
    }
  }
}
function updateWatcherAI(m, dt, dist) {
  const seen = playerSees(m);
  m.frozen = !seen; // v15 INVERSÉ : il ne se déplace QUE quand tu le regardes
  if (!player.hidden) {
    m.hiddenT = 0;
    m.lastKnown = { x: player.x, z: player.z };
  } else {
    m.hiddenT = (m.hiddenT || 0) + dt;
  }
  let spd = 0;
  if (seen && !player.hidden) {
    // tu le regardes : il MARCHE vers toi, de plus en plus vite
    m.pathTimer = (m.pathTimer || 0) - dt;
    if (m.pathTimer <= 0 || !m.path.length) {
      const p = bfsPath(worldToCellX(m.x), worldToCellZ(m.z), worldToCellX(player.x), worldToCellZ(player.z), false);
      if (p) m.path = p;
      m.pathTimer = 0.5;
    }
    let mvx = 0, mvz = 0;
    if (m.path.length) {
      const wp = m.path[0];
      const wdx = wp.x - m.x, wdz = wp.z - m.z, wd = Math.hypot(wdx, wdz);
      if (wd < 0.35) m.path.shift();
      else { mvx = wdx / wd; mvz = wdz / wd; }
    } else if (dist > 0.001) {
      const ddx = player.x - m.x, ddz = player.z - m.z, dd = Math.hypot(ddx, ddz) || 1;
      if (dd > 0.35) { mvx = ddx / dd; mvz = ddz / dd; }
    }
    const rush = dist > 7 ? 1.2 : 1;
    spd = Math.hypot(mvx, mvz) * m.speed * rush;
    const mBlocked = (x, z) => { const c = worldToCellX(x), r = worldToCellZ(z); return isSolidCell(c, r) || isCrawlCell(c, r) || isLockedRoomCell(c, r) || isSafeCell(c, r); };
    const nx = m.x + mvx * m.speed * rush * dt, nz = m.z + mvz * m.speed * rush * dt;
    if (!(mvx || mvz) || !mBlocked(nx, m.z)) m.x = nx;
    if (!(mvx || mvz) || !mBlocked(m.x, nz)) m.z = nz;
    if (wardrobes.length && (mvx || mvz)) {
      const ox = m.x, oz = m.z;
      ({ x: m.x, z: m.z } = resolveWardrobes(m.x, m.z, 0.42));
      if (mBlocked(m.x, m.z)) { m.x = ox; m.z = oz; }
    }
    monsterStuckCheck(m, dt);
    if (mvx || mvz) {
      const targetRot = Math.atan2(mvx, mvz) + (m.model.gltf ? 0 : Math.PI);
      let dr = targetRot - m.model.group.rotation.y;
      while (dr > Math.PI) dr -= Math.PI * 2;
      while (dr < -Math.PI) dr += Math.PI * 2;
      m.model.group.rotation.y += dr * Math.min(1, dt * 8);
    }
    m.stepAcc = (m.stepAcc || 0) + spd * dt;
    if (m.stepAcc > 1.0) {
      m.stepAcc = 0;
      const v = Math.max(0, 0.45 - dist * 0.02);
      if (v > 0.01) monsterStep(v * (dist > 7 ? 1.15 : 0.8));
    }
    if (dist < 8) {
      m.furyT = (m.furyT === undefined ? 1.2 : m.furyT) - dt;
      if (m.furyT <= 0) {
        m.furyT = 2.0 + Math.random() * 1.6;
        playSample('growl', { vol: Math.max(0.08, Math.min(0.5, 0.55 - dist * 0.05)), rate: 0.72, once: true });
      }
    }
  } else {
    // figé : statue. Il pivote à peine, il t'attend. Si tu restes caché trop longtemps, il oublie.
    const targetRot = Math.atan2(player.x - m.x, player.z - m.z) + (m.model.gltf ? 0 : Math.PI);
    let dr = targetRot - m.model.group.rotation.y;
    while (dr > Math.PI) dr -= Math.PI * 2;
    while (dr < -Math.PI) dr += Math.PI * 2;
    m.model.group.rotation.y += dr * Math.min(1, dt * 0.8);
    m.path = [];
  }
  // murmures qui se rapprochent
  m.whT = (m.whT === undefined ? 2.5 : m.whT) - dt;
  if (m.whT <= 0 && dist < 12) {
    m.whT = 1.8 + Math.random() * 2.6;
    whisper();
    playNoise(0.05, 500 + Math.random() * 400, Math.max(0.02, 0.14 - dist * 0.01), 'bandpass');
  }
  updateWatcherAnim(m, spd, dt, !seen);
  if (dist < m.catchDist && player.alive && scareTimer <= 0 && seen && !player.hidden) {
    killer = m;
    die();
  }
  return dist;
}
function updateWatcherAnim(m, spd, dt, frozen) {
  const clips = Object.keys(m.model.actions);
  if (clips.length) {
    const name = clips.find(c => /walk/i.test(c)) || clips[0];
    const act = m.model.actions[name];
    if (m.model.current !== name) {
      if (m.model.current && m.model.actions[m.model.current]) m.model.actions[m.model.current].fadeOut(0.2);
      act.reset().fadeIn(0.2).play();
      m.model.current = name;
    }
    act.timeScale = 1.25;
    act.paused = frozen || spd < 0.05;
  } else if (m.model.obj) {
    m.model.phase = (m.model.phase || 0) + dt * (2.4 + spd * 2.6);
    const amp = Math.min(1, spd / 2.6);
    m.model.obj.rotation.z = Math.sin(m.model.phase) * 0.06 * (0.35 + amp);
    m.model.obj.rotation.x = frozen ? 0 : 0.1 * (0.5 + amp);
  }
  m.model.mixer.update(frozen ? 0 : dt);
  m.model.group.position.set(m.x, 0, m.z);
}
let pistolMixer = null, pistolActions = null, pistolCur = null, pistolOneShot = 0;
function playPistolClip(kind) {
  if (!pistolMixer || !pistolActions) return 0;
  const rx = { fire: /schot|fire/i, reload: /herladen|reload/i, idle: /rust|idle/i, empty: /leeg|empty/i, swap: /wisselen|switch/i };
  const re = rx[kind];
  const name = Object.keys(pistolActions).find(n => re.test(n));
  if (!name) return 0;
  const a = pistolActions[name];
  if (kind === 'idle') {
    if (pistolCur !== name) { a.reset().fadeIn(0.18).play(); pistolCur = name; }
    return 0;
  }
  a.reset().setLoop(THREE.LoopOnce, 1).clampWhenFinished = true;
  a.fadeIn(0.03).play();
  pistolCur = name;
  const dur = a.getClip().duration || 0.3;
  pistolOneShot = dur;
  return dur;
}
function applyPistolModel() {
  if (pistolApplied || !gltfCache.pistol || !gunGroup) return;
  pistolApplied = true;
  while (gunGroup.children.length) gunGroup.remove(gunGroup.children[0]);
  pistolMixer = null; pistolActions = null; pistolCur = null; pistolOneShot = 0;
  const obj = gltfCache.pistol.scene.clone(true);
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  obj.scale.setScalar(0.34 / Math.max(size.x, size.y, size.z, 0.001));
  if (size.y >= size.x && size.y >= size.z) obj.rotation.x = -Math.PI / 2;
  else if (size.x > size.z) {
    // M1911 (animé) : crosse côté +X, canon vers -X → rotation -π/2 pour canon vers -Z (l'avant)
    const isM1911 = (gltfCache.pistol.animations || []).length > 0;
    obj.rotation.y = isM1911 ? -Math.PI / 2 : Math.PI / 2;
  }
  obj.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(obj);
  const c2 = b2.getCenter(new THREE.Vector3());
  obj.position.sub(c2);
  obj.position.z = -0.08;
  obj.traverse(o => {
    if (o.isMesh) {
      o.castShadow = false; o.frustumCulled = false;
      // dé-métallisation : metalness 1 sans envMap = pistolet noir invisible
      o.material = o.material.clone();
      if (o.material.isMeshStandardMaterial) {
        o.material.metalness = Math.min(o.material.metalness, 0.4);
        o.material.roughness = Math.max(o.material.roughness, 0.5);
      }
    }
  });
  gunGroup.add(obj);
  const clips = gltfCache.pistol.animations || [];
  if (clips.length) {
    pistolMixer = new THREE.AnimationMixer(obj);
    pistolActions = {};
    for (const clip of clips) pistolActions[clip.name] = pistolMixer.clipAction(clip);
    playPistolClip('idle');
  }
  gunSlide = null;
  gunFlash = glowSprite('rgba(255,220,120,1)', 0.3);
  gunFlash.position.set(0, 0.04, -0.28);
  gunFlash.visible = false;
  gunGroup.add(gunFlash);
  gunFlashLight = new THREE.PointLight(0xffc26a, 0, 7, 2);
  gunFlashLight.position.set(0, 0.05, -0.32);
  gunGroup.add(gunFlashLight);
}

function spawnMonster(type, minDistFromPlayer = 10) {
  const model = buildMonsterModel(type);
  scene.add(model.group);
  let best = null, bestD = -1;
  for (let i = 0; i < 200; i++) {
    const s = floorCells[Math.floor(Math.random() * floorCells.length)];
    if (s.ch !== '.' || isBarricadeCell(s.c, s.r) || isCrawlCell(s.c, s.r) || isDoorCell(s.c, s.r) || isLockedRoomCell(s.c, s.r) || isSafeCell(s.c, s.r)) continue;
    const d = Math.abs(s.c - worldToCellX(player.x)) + Math.abs(s.r - worldToCellZ(player.z));
    if (d >= minDistFromPlayer && d > bestD) { bestD = d; best = s; }
  }
  if (!best) { best = floorCells.find(s => s.ch === '.') || floorCells[0]; bestD = 0; }
  const m = {
    type, model, alive: true,
    x: cellCenterX(best.c), z: cellCenterZ(best.r),
    state: 'patrol',
    speed: type === 'vestige' ? 2.2 : type === 'watcher' ? 2.9 : type === 'effroi' ? 2.3 : 2.6,
    chaseSpeed: type === 'vestige' ? (isHard() ? 5.3 : 4.7) : type === 'watcher' ? (isHard() ? 4.1 : 3.5) : type === 'effroi' ? (isHard() ? 3.9 : 3.4) : (isHard() ? 5.4 : 5.0),
    // v13 : portées réduites — on ne te repère plus à travers tout l'asile
    // (l'Effroi, lui, sait TOUJOURS où tu es — portée infinie)
    sightRange: type === 'effroi' ? 60 : type === 'vestige' ? (isHard() ? 15 : 12) : type === 'watcher' ? (isHard() ? 24 : 19) : (isHard() ? 12 : 9),
    catchDist: type === 'effroi' ? 1.25 : type === 'vestige' ? 1.15 : type === 'watcher' ? 1.05 : 0.95,
    path: [], pathTimer: 0, phase: Math.random() * 6,
    lastKnown: null, loseTimer: 0, scanTimer: 0,
    stepAcc: 0, stun: 0, hp: type === 'effroi' ? 4 : 2, respawn: 0, frozen: false,
  };
  monsters.push(m);
  return m;
}

function spawnWatcher(dist) {
  spawnMonster('watcher', dist);
  toast('Le VEILLEUR — il ne bouge QUE quand tu le regardes. Détourne les yeux et il se fige.', 6000);
  whisper();
  playNoise(0.35, 260, 0.3);
}
function spawnEffroi(dist) {
  spawnMonster('effroi', dist);
  toast('Quelque chose se dresse dans les cuves… L\'EFFROI n\'avance que quand tu ne le regardes pas.', 6500);
  playNoise(0.5, 2400, 0.2, 'highpass');
  whisper();
}

function emitNoise(x, z, radius) {
  for (const m of monsters) {
    if (!m.alive || m.state === 'chase') continue;
    const d = Math.hypot(m.x - x, m.z - z);
    if (d < radius) {
      m.state = 'search';
      m.lastKnown = { x, z };
      m.scanTimer = 4;
      m.path = [];
    }
  }
}

function monsterCanSee(m) {
  const dx = player.x - m.x, dz = player.z - m.z;
  const dist = Math.hypot(dx, dz);
  if (player.hidden) return false;
  const range = (player.battery > 0 ? m.sightRange : m.sightRange * 0.45) * (player.crouch ? 0.7 : 1);
  if (dist > range) return false;
  if (dist < 2.5) return true;
  return lineOfSight(m.x, m.z, player.x, player.z);
}

function updateMonsterAI(m, dt) {
  if (!m.alive) {
    if (m.respawn > 0) {
      m.respawn -= dt;
      if (m.respawn <= 0) {
        let best = null, bestD = -1;
        for (let i = 0; i < 200; i++) {
          const s = floorCells[Math.floor(Math.random() * floorCells.length)];
          if (s.ch !== '.' || isBarricadeCell(s.c, s.r) || isCrawlCell(s.c, s.r) || isDoorCell(s.c, s.r) || isLockedRoomCell(s.c, s.r) || isSafeCell(s.c, s.r)) continue;
          const d = Math.abs(s.c - worldToCellX(player.x)) + Math.abs(s.r - worldToCellZ(player.z));
          if (d > bestD) { bestD = d; best = s; }
        }
        m.x = cellCenterX(best.c); m.z = cellCenterZ(best.r);
        m.alive = true; m.hp = 2; m.state = 'patrol'; m.path = [];
        scene.add(m.model.group);
        playNoise(0.4, 90, 0.2);
      }
    }
    return Infinity;
  }

  const dx = player.x - m.x, dz = player.z - m.z;
  const dist = Math.hypot(dx, dz);

  if (m.stun > 0) {
    m.stun -= dt;
    // animation de recul
    m.model.group.position.set(m.x, 0, m.z);
    return dist;
  }

  if (m.type === 'watcher') return updateWatcherAI(m, dt, dist);
  if (m.type === 'effroi') return updateEffroiAI(m, dt, dist);

  let noiseRadius = 0;
  const moving = Math.abs(input.fwd) > 0.1 || Math.abs(input.strafe) > 0.1 ||
    keys['KeyW'] || keys['KeyA'] || keys['KeyS'] || keys['KeyD'];
  if (moving) {
    if (input.sprint || keys['ShiftLeft'] || keys['ShiftRight']) noiseRadius = 13;
    else if (player.crouch) noiseRadius = 2.5;
    else noiseRadius = 7;
  }
  const hearsBoost = m.type === 'crawler' ? 1.3 : 1;
  if (player.hidden) noiseRadius = 0;
  const sees = monsterCanSee(m);

  // garde-fou anti-camping v2 : à moins de 6 m de ta cachette plus de 2,5 s -> il abandonne pour de bon 9 s
  if (m.campCooldown > 0) {
    m.campCooldown -= dt;
    if (player.hidden) { m.state = 'patrol'; m.pathTimer = Math.min(m.pathTimer, 0.5); }
  }
  if (player.hidden && dist < 6) {
    m.campT = (m.campT || 0) + dt;
    if (m.campT > 2.5) {
      m.campT = 0; m.campCooldown = 9; m.state = 'patrol'; m.path = []; m.pathTimer = 0; m.lastKnown = null; m.loseTimer = 0;
      teleportMonsterFar(m, 10); // v15 ULTIME : il est téléporté loin immédiatement
    }
  } else m.campT = 0;

  if (sees) {
    m.campCooldown = 0;
    if (m.state !== 'chase') {
      m.state = 'chase';
      playNoise(0.5, m.type === 'crawler' ? 400 : 200, 0.25);
      if (m.type === 'vestige') toast('LE VESTIGE T\'A VUE — COURS !', 1600);
      else toast('Le rampant te file — TIRE ou COURS !', 1600);
    }
    m.lastKnown = { x: player.x, z: player.z };
    m.loseTimer = 0;
  } else if (m.state === 'chase') {
    // caché : il perd ta trace 2,5× plus vite — il ne reste pas planté devant l'armoire
    m.loseTimer += dt * (player.hidden ? 2.5 : 1);
    if (noiseRadius > 0 && dist < noiseRadius * hearsBoost) {
      m.lastKnown = { x: player.x, z: player.z };
      m.loseTimer = 3;
    }
    if (m.loseTimer > 5) { m.state = 'search'; m.path = []; m.scanTimer = player.hidden ? 1.5 : 4; }
  } else if (m.state === 'search') {
    m.scanTimer -= dt;
    if (m.scanTimer <= 0) m.state = 'patrol';
  } else {
    if (noiseRadius > 0 && dist < noiseRadius * hearsBoost) {
      m.state = 'search';
      m.lastKnown = { x: player.x, z: player.z };
      m.scanTimer = 4;
      m.path = [];
    }
  }

  let target = null, speed = m.speed;
  if (m.state === 'chase') {
    speed = m.chaseSpeed;
    // joueur caché : il ne sait plus où tu es — il rejoint le dernier point connu, pas ta cachette
    const t = (player.hidden && m.lastKnown) ? m.lastKnown : { x: player.x, z: player.z };
    target = { c: worldToCellX(t.x), r: worldToCellZ(t.z) };
  } else if (m.state === 'search' && m.lastKnown) {
    speed = m.speed * 1.45;
    target = { c: worldToCellX(m.lastKnown.x), r: worldToCellZ(m.lastKnown.z) };
  } else {
    if (!m.path || m.path.length === 0) {
      // patrouille : privilégie les zones LOIN du joueur (pas de camping autour de l'armoire)
      const pc = worldToCellX(player.x), pr = worldToCellZ(player.z);
      let far = null, farD = -1;
      for (let i = 0; i < 60; i++) {
        const s = floorCells[Math.floor(Math.random() * floorCells.length)];
        if (s.ch !== '.' || isBarricadeCell(s.c, s.r) || (m.type !== 'crawler' && isCrawlCell(s.c, s.r)) || isLockedRoomCell(s.c, s.r) || isDoorCell(s.c, s.r) || isSafeCell(s.c, s.r)) continue;
        const d = Math.abs(s.c - pc) + Math.abs(s.r - pr);
        if (d > farD) { farD = d; far = s; }
      }
      if (far && farD >= (player.hidden ? 7 : 4)) target = { c: far.c, r: far.r };
      if (!target) {
        const s = floorCells[Math.floor(Math.random() * floorCells.length)];
        if (!isBarricadeCell(s.c, s.r) && (m.type === 'crawler' || !isCrawlCell(s.c, s.r)) && !isLockedRoomCell(s.c, s.r) && !isDoorCell(s.c, s.r) && !isSafeCell(s.c, s.r)) target = { c: s.c, r: s.r };
      }
    }
  }

  m.pathTimer -= dt;
  if (target && (m.pathTimer <= 0 || m.path.length === 0)) {
    const p = bfsPath(worldToCellX(m.x), worldToCellZ(m.z), target.c, target.r, m.type === 'crawler');
    if (p) m.path = p;
    m.pathTimer = m.state === 'chase' ? 0.4 : 1.5;
  }

  let mvx = 0, mvz = 0;
  if (m.path.length > 0) {
    const wp = m.path[0];
    const wdx = wp.x - m.x, wdz = wp.z - m.z;
    const wd = Math.hypot(wdx, wdz);
    if (wd < 0.35) m.path.shift();
    else { mvx = wdx / wd; mvz = wdz / wd; }
  } else if (m.state === 'chase' && dist > 0.001) {
    // caché : il ne fonce PAS vers ta position réelle (il resterait collé à l'armoire) — il va au dernier point connu
    const tgt = (player.hidden && m.lastKnown) ? m.lastKnown : { x: player.x, z: player.z };
    const tdx = tgt.x - m.x, tdz = tgt.z - m.z, td = Math.hypot(tdx, tdz) || 1;
    if (td > 0.35) { mvx = tdx / td; mvz = tdz / td; }
  }
  const mBlocked = (x, z) => { const c = worldToCellX(x), r = worldToCellZ(z); return isSolidCell(c, r) || (m.type !== 'crawler' && isCrawlCell(c, r)) || isLockedRoomCell(c, r) || isSafeCell(c, r); };
  const nx = m.x + mvx * speed * dt, nz = m.z + mvz * speed * dt;
  if (!(mvx || mvz) || !mBlocked(nx, m.z)) m.x = nx;
  if (!(mvx || mvz) || !mBlocked(m.x, nz)) m.z = nz;
  if (wardrobes.length && (mvx || mvz)) {
    const ox = m.x, oz = m.z;
    ({ x: m.x, z: m.z } = resolveWardrobes(m.x, m.z, 0.42));
    if (mBlocked(m.x, m.z)) { m.x = ox; m.z = oz; } // jamais poussé dans un mur
  }
  monsterStuckCheck(m, dt);

  if (mvx || mvz) {
    const targetRot = Math.atan2(mvx, mvz) + (m.model.gltf ? 0 : Math.PI);
    let d = targetRot - m.model.group.rotation.y;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    m.model.group.rotation.y += d * Math.min(1, dt * 8);
  }
  const spd = Math.hypot(mvx, mvz) * speed;
  m.phase += spd * dt * (m.type === 'crawler' ? 4.5 : 2.4);
  const s = Math.sin(m.phase), c = Math.cos(m.phase);

  if (m.model.gltf) {
    updateMonsterAnim(m, spd, dt);
    m.model.group.position.set(m.x, 0, m.z);
  } else if (m.type === 'vestige') {
    const amp = Math.min(1, spd / 3.5) * 0.75;
    m.model.legL.rotation.x = s * amp;
    m.model.legR.rotation.x = -s * amp;
    m.model.armL.rotation.x = -s * amp * 0.8 + (m.state === 'chase' ? -0.9 : 0.1);
    m.model.armR.rotation.x = s * amp * 0.8 + (m.state === 'chase' ? -0.9 : 0.1);
    m.model.armL.rotation.z = 0.12 + Math.abs(c) * 0.06;
    m.model.armR.rotation.z = -0.12 - Math.abs(c) * 0.06;
    m.model.torso.rotation.y = c * 0.08 * Math.min(1, spd);
    m.model.head.rotation.y = Math.sin(m.phase * 0.5) * 0.15;
    m.model.head.rotation.x = m.state === 'chase' ? 0.25 : Math.sin(m.phase * 0.3) * 0.1;
    m.model.group.position.set(m.x, Math.abs(c) * 0.05 * Math.min(1, spd), m.z);
  } else {
    const amp = Math.min(1, spd / 3) * 0.9;
    m.model.legs[0].rotation.x = s * amp;
    m.model.legs[3].rotation.x = s * amp;
    m.model.legs[1].rotation.x = -s * amp;
    m.model.legs[2].rotation.x = -s * amp;
    m.model.body.position.y = 0.55 + Math.abs(c) * 0.04;
    m.model.head.rotation.y = Math.sin(m.phase * 0.7) * 0.2;
    m.model.group.position.set(m.x, 0, m.z);
  }

  m.stepAcc += spd * dt;
  const stepLen = m.type === 'crawler' ? 0.7 : 1.1;
  if (m.stepAcc > stepLen) {
    m.stepAcc = 0;
    const v = Math.max(0, 0.5 - dist * 0.02);
    if (v > 0.01) {
      if (m.type === 'crawler') skitter(v);
      else monsterStep(v);
    }
  }

  if (growlGain && m.type === 'vestige') {
    const targetGain = m.state === 'chase' ? Math.max(0.05, 0.28 - dist * 0.012)
      : m.state === 'search' ? 0.05 : 0.015;
    growlGain.gain.value += (targetGain - growlGain.gain.value) * Math.min(1, dt * 3);
  }

  m.growlTimer = (m.growlTimer || 2 + Math.random() * 4) - dt;
  if (m.growlTimer <= 0 && dist < 14) {
    m.growlTimer = 4 + Math.random() * 6;
    const gv = Math.max(0.04, Math.min(0.6, 0.7 - dist * 0.045));
    if (!playSample('growl', { vol: gv, rate: m.type === 'crawler' ? 1.25 : 0.9, once: true })) {
      if (m.state === 'chase' && growlGain) { growlGain.gain.value = Math.min(0.35, growlGain.gain.value + 0.1); }
    }
  }

  if (dist < m.catchDist && player.alive && scareTimer <= 0 && (!player.hidden || m.state === 'chase')) {
    if (player.hidden) {
      player.hidden = false;
      stopSample('breath');
      const ov = $('hide-overlay');
      if (ov) ov.classList.remove('active');
      playSample('door', { vol: 0.4, rate: 0.9, once: true });
    }
    killer = m;
    die();
  }
  return dist;
}

// ============================================================
//  AUDIO PROCÉDURAL
// ============================================================
//  SONS RÉELS (fichiers) — repli procédural conservé si absent
// ============================================================
const SND_FILES = {
  ambience: 'sounds/ambience.ogg',
  heartbeat: 'sounds/heartbeat.wav',
  growl: 'sounds/growl.mp3',
  scream: 'sounds/scream.ogg',
  gunshot: 'sounds/gunshot.wav',
  reload: 'sounds/reload.mp3',
  jumpscare: 'sounds/jumpscare.mp3',
  footstep: 'sounds/footstep.ogg',
  door: 'sounds/door.wav',
  breath: 'sounds/breath.ogg',
};
const SND = {};
let SND_BUS = null, ambienceStarted = false;
const SND_last = {};
function preloadSounds() {
  if (!AC) return;
  if (!SND_BUS) { SND_BUS = AC.createGain(); SND_BUS.gain.value = 1; SND_BUS.connect(master); }
  const EMB = (typeof window !== 'undefined' && window.__EMBED__) || {};
  for (const [key, url] of Object.entries(SND_FILES)) {
    if (SND[key] || SND[key + '_fail']) continue;
    const src = (EMB.sounds && EMB.sounds[key]) || url;
    fetch(src).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status))
      .then(ab => AC.decodeAudioData(ab))
      .then(buf => {
        SND[key] = buf;
        if (key === 'ambience' && !ambienceStarted) startAmbienceLoop();
      })
      .catch(() => { SND[key + '_fail'] = true; });
  }
}
function startAmbienceLoop() {
  if (!AC || !SND.ambience || ambienceStarted) return;
  ambienceStarted = true;
  const src = AC.createBufferSource();
  src.buffer = SND.ambience; src.loop = true;
  const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
  const g = AC.createGain(); g.gain.value = 0.5;
  src.connect(lp); lp.connect(g); g.connect(SND_BUS || master);
  src.start();
}
function playSample(key, opts = {}) {
  if (!AC || !SND[key]) return false;
  const { vol = 0.5, rate = 1, offset = 0, duration = 0, loop = false, once = false } = opts;
  if (once && SND_last[key]) { try { SND_last[key].stop(); } catch (e) {} }
  const src = AC.createBufferSource();
  src.buffer = SND[key];
  src.playbackRate.value = rate;
  src.loop = loop;
  const g = AC.createGain(); g.gain.value = vol;
  src.connect(g); g.connect(SND_BUS || master);
  src.start(0, offset, duration || undefined);
  SND_last[key] = src;
  src.onended = () => { if (SND_last[key] === src) SND_last[key] = null; };
  return true;
}
function stopSample(key) {
  if (SND_last[key]) { try { SND_last[key].stop(); } catch (e) {} SND_last[key] = null; }
}

// ============================================================
let AC = null, master = null, growlGain = null;
let heartbeatAcc = 0, creakTimer = 6;
function initAudio() {
  if (AC) { unlockAudio(); return; }
  AC = new (window.AudioContext || window.webkitAudioContext)();
  if (AC.state === 'suspended' && AC.resume) AC.resume().catch(() => {});
  master = AC.createGain(); master.gain.value = 0.9; master.connect(AC.destination);

  const droneGain = AC.createGain(); droneGain.gain.value = 0.07;
  const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160;
  const o1 = AC.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 47;
  const o2 = AC.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 47.6;
  o1.connect(lp); o2.connect(lp); lp.connect(droneGain); droneGain.connect(master);
  o1.start(); o2.start();

  const nBuf = noiseBuffer(3);
  const wind = AC.createBufferSource(); wind.buffer = nBuf; wind.loop = true;
  const bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 280; bp.Q.value = 0.6;
  const wg = AC.createGain(); wg.gain.value = 0.045;
  wind.connect(bp); bp.connect(wg); wg.connect(master); wind.start();

  const growlOsc = AC.createOscillator(); growlOsc.type = 'sawtooth'; growlOsc.frequency.value = 58;
  const lfo = AC.createOscillator(); lfo.frequency.value = 7;
  const lfoG = AC.createGain(); lfoG.gain.value = 14;
  lfo.connect(lfoG); lfoG.connect(growlOsc.frequency);
  const gf = AC.createBiquadFilter(); gf.type = 'lowpass'; gf.frequency.value = 400;
  growlGain = AC.createGain(); growlGain.gain.value = 0;
  growlOsc.connect(gf); gf.connect(growlGain); growlGain.connect(master);
  growlOsc.start(); lfo.start();
  preloadSounds();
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
function footstep(vol, pitch = 420) {
  const dur = SND.footstep ? Math.max(0.2, Math.min(0.5, SND.footstep.duration * 0.4)) : 0.45;
  const off = SND.footstep ? Math.random() * Math.max(0.01, SND.footstep.duration - dur) : 0;
  if (playSample('footstep', { vol: Math.min(0.5, vol * 4.5), rate: 0.92 + Math.random() * 0.2, offset: off, duration: dur })) return;
  playNoise(0.09, pitch, vol);
}
function monsterStep(vol) {
  const dur = SND.footstep ? Math.max(0.2, Math.min(0.6, SND.footstep.duration * 0.5)) : 0.5;
  const off = SND.footstep ? Math.random() * Math.max(0.01, SND.footstep.duration - dur) : 0;
  playSample('footstep', { vol: Math.min(0.65, vol * 3.2), rate: 0.5, offset: off, duration: dur });
  if (!AC) return;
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
function skitter(vol) { playNoise(0.06, 900, vol * 0.7, 'highpass'); }
function squeal() {
  if (!AC) return;
  const o = AC.createOscillator(); o.type = 'square';
  o.frequency.setValueAtTime(1300, AC.currentTime);
  o.frequency.exponentialRampToValueAtTime(180, AC.currentTime + 0.5);
  const g = AC.createGain();
  g.gain.setValueAtTime(0.1, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + 0.55);
  o.connect(g); g.connect(master); o.start(); o.stop(AC.currentTime + 0.6);
}
function gunshotSound() {
  if (!AC) return;
  if (playSample('gunshot', { vol: 0.75 })) return;
  playNoise(0.12, 900, 0.55);
  playNoise(0.4, 150, 0.3);
  setTimeout(() => playNoise(0.3, 300, 0.08), 180);
  const o = AC.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(110, AC.currentTime);
  o.frequency.exponentialRampToValueAtTime(40, AC.currentTime + 0.12);
  const g = AC.createGain();
  g.gain.setValueAtTime(0.4, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + 0.15);
  o.connect(g); g.connect(master); o.start(); o.stop(AC.currentTime + 0.18);
}
function valveSound() {
  if (!AC) return;
  creak();
  const src = AC.createBufferSource(); src.buffer = noiseBuffer(2);
  const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, AC.currentTime);
  g.gain.linearRampToValueAtTime(0.12, AC.currentTime + 0.5);
  g.gain.linearRampToValueAtTime(0.0001, AC.currentTime + 2);
  src.connect(f); f.connect(g); g.connect(master); src.start();
}
function heartbeat(vol) {
  if (!AC) return;
  if (playSample('heartbeat', { vol: Math.min(0.5, vol * 2.6), once: true })) return;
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
function whisper() {
  if (!AC) return;
  const src = AC.createBufferSource(); src.buffer = noiseBuffer(1.2);
  const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 6;
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, AC.currentTime);
  g.gain.linearRampToValueAtTime(0.06, AC.currentTime + 0.3);
  g.gain.linearRampToValueAtTime(0.0001, AC.currentTime + 1.1);
  src.connect(f); f.connect(g); g.connect(master);
  src.start();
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
function doorGrind() {
  if (!AC) return;
  playSample('door', { vol: 0.32, once: true });
  const src = AC.createBufferSource(); src.buffer = noiseBuffer(2.5);
  const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 90; f.Q.value = 2;
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, AC.currentTime);
  g.gain.linearRampToValueAtTime(0.28, AC.currentTime + 0.3);
  g.gain.linearRampToValueAtTime(0.16, AC.currentTime + 1.6);
  g.gain.linearRampToValueAtTime(0.0001, AC.currentTime + 2.4);
  src.connect(f); f.connect(g); g.connect(master); src.start();
  const o = AC.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(55, AC.currentTime);
  o.frequency.linearRampToValueAtTime(38, AC.currentTime + 2.2);
  const og = AC.createGain();
  og.gain.setValueAtTime(0.12, AC.currentTime);
  og.gain.linearRampToValueAtTime(0.0001, AC.currentTime + 2.3);
  o.connect(og); og.connect(master); o.start(); o.stop(AC.currentTime + 2.35);
}
function paperSound() {
  if (!AC) return;
  playNoise(0.22, 2600, 0.07, 'highpass');
  setTimeout(() => playNoise(0.15, 3100, 0.04, 'highpass'), 120);
}
function distantScream() {
  if (!AC) return;
  if (playSample('scream', { vol: 0.28, rate: 0.82 + Math.random() * 0.1 })) return;
  const o = AC.createOscillator(); o.type = 'sawtooth';
  const f0 = 500 + Math.random() * 300;
  o.frequency.setValueAtTime(f0, AC.currentTime);
  o.frequency.linearRampToValueAtTime(f0 * 1.4, AC.currentTime + 0.4);
  o.frequency.exponentialRampToValueAtTime(90, AC.currentTime + 1.6);
  const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, AC.currentTime);
  g.gain.linearRampToValueAtTime(0.035, AC.currentTime + 0.25);
  g.gain.linearRampToValueAtTime(0.0001, AC.currentTime + 1.7);
  o.connect(f); f.connect(g); g.connect(master); o.start(); o.stop(AC.currentTime + 1.75);
}

// ============================================================
//  HISTOIRE
// ============================================================
const PROLOGUE = [
  { page: "— I —", text: "12 octobre 1963. L'asile psychiatrique Saint-Aubin lance le protocole ÉCHO : quarante jours d'obscurité totale, pour « extraire » la peur des patients et la recueillir à part. On l'appela le Vestige.\n\nQuarante jours plus tard, les néons s'éteignirent pour de bon." },
  { page: "— II —", text: "1974. L'asile ferme définitivement. Quarante-deux patients sont transférés vers d'autres murs.\n\nUn seul manque à l'appel : le patient 13. Sa cellule était verrouillée de l'intérieur. On ne l'a jamais retrouvé." },
  { page: "— III —", text: "Aujourd'hui. Tu t'appelles Léa Vasseur.\n\nDans ta poche : la dernière lettre de ton grand-père, disparu ici il y a un mois. Une lampe torche à moitié morte, et le pistolet de service de grand-mère, au cas où.\n\nLa porte se referme derrière toi. Quelque part dans le noir, quelque chose vient d'ouvrir les yeux." },
];
const PROLOGUE_CUVES = "Sous l'asile, les cuves du protocole ÉCHO attendent encore, pleines d'une eau noire qui n'évapore jamais.\n\nD'après le carnet de grand-père : trois vannes ouvrent la vidange. Quand les cuves seront vides, le Vestige n'aura plus nulle part où revenir.\n\nMais l'eau abrite autre chose. Quelque chose de plus rapide.";

const NOTES = [
  { title: "Registre d'admission — 12/10/1963", text: "Patient 13 : Élias MAROQUE, 34 ans. Transféré de Saint-Dizier.\nDiagnostic : névrose phobique aiguë — peur violente de la lumière artificielle.\n\nNote du Dr Vasseur : « Sujet idéal pour le protocole ÉCHO. Sa peur est déjà si grandie qu'on pourrait presque la voir. »" },
  { title: "Protocole ÉCHO — extrait confidentiel", text: "Principe : priver le sujet de tout stimulus lumineux pendant quarante jours.\n\n« La peur, privée d'objet, finit par se détacher du corps. Nous la recueillerons dans les cuves du sous-sol. Nous la nommerons le Vestige. »" },
  { title: "Journal de l'infirmière Roux — jour 11", text: "Le patient 13 ne parle plus. Il dessine, dans le noir complet, des couloirs qui n'existent pas.\n\nCette nuit, j'ai trouvé ses dessins affichés sur tout le service. Ils mènent tous au même endroit : la porte de sécurité du bloc est." },
  { title: "Rapport de gendarmerie — 03/11/1963", text: "Neuf soignants introuvables après la panne générale.\n\nLes caméras du couloir B montrent une silhouette se déplaçant à quatre pattes, au plafond. La pellicule a fondu avant d'être développée. Aucune trace d'effraction." },
  { title: "Page arrachée — carnet du Dr Vasseur", text: "Nous avions tout faux. La peur ne se détache pas du sujet. Elle S'ACCUMULE, dans les murs, dans l'eau des cuves.\n\nLe Vestige se nourrit de ce qui reste quand on éteint la lumière.\n\nConsignes : éteindre les néons. Ne pas courir. Ne jamais prononcer son prénom." },
  { title: "Ordre d'évacuation — mars 1974", text: "Fermeture définitive de l'établissement. 42 patients transférés.\n\nConstat du huissier : la cellule 13 est vide, mais la porte était verrouillée de l'intérieur. Les scellés n'ont jamais été retirés.\n\nLes cuves du sous-sol, elles, ont été retrouvées ouvertes." },
  { title: "Lettre de grand-père — adressée à Léa", text: "Si tu lis ceci, il me reste peu de temps, et j'y suis retourné. Pardonne-moi de te laisser cela.\n\nJ'ai compris comment l'affaiblir : le bloc sécurité. Quatre fusibles, comme pour la porte. Tant que le Vestige existe, il chasse tout ce qui porte le sang des Vasseur.\n\nNe lui montre pas ta lampe. Et surtout, Léa : il m'a appelé par mon prénom.\n\nS'il te poursuit jusqu'ici, tire. Les balles ne le tuent pas — mais elles le blessent dans ce qui lui tient lieu d'orgueil." },
  { title: "Le dernier dessin", text: "Une chambre d'enfant, fusain sur papier. Une femme qui court vers une porte ouverte. Derrière elle, une silhouette sans visage tend la main.\n\nSous le dessin, la même phrase, répétée cent fois, de plus en plus grande :\n\nLE SANG APPELLE LE SANG." },
];

const FUSE_BEATS = [
  "L'intercom crépite : « ...éteins la lumière... ELLE VOIT LA LUMIÈRE... »",
  "Du sang frais coule sur le mur du fond. Quelque chose a traîné un corps vers la morgue, il y a quelques minutes à peine.",
  "Une voix chuchote ton prénom. Elle ne vient pas des couloirs. Elle vient des murs.\n\nUn fracas au plafond : quelque chose d'autre s'est réveillé.",
  "« Tu lui ressembles tant, Léa. »\nLa porte de sortie gronde et s'ouvre.",
];
const VALVE_BEATS = [
  "Première vanne ouverte. L'eau noire s'engouffre dans la galerie. Quelque part, le Vestige hurle.",
  "Deuxième vanne. L'eau baisse. Au fond des cuves, on distingue des corps. Ils bougent encore, doucement.",
  "Dernière vanne. Les cuves se vident. Un hurlement déchire le sous-sol — REJOINS LA BONDE. VITE.",
];
const DEATH_LINES = [
  "Le Vestige ne laisse jamais personne partir de Saint-Aubin.",
  "« Tu lui ressembles tant », disait la lettre.",
  "Les murs de Saint-Aubin gardent tout. Surtout toi.",
  "La peur, privée d'objet, t'a enfin trouvée.",
  "Le sang appelle le sang. Le sang est toujours exaucé.",
];
const WIN1_LINE = "Tu déboules dehors, dans le froid de la nuit. Derrière toi, la porte de sécurité se referme seule.\n\nMais dans ton carnet, la dernière page du dessin s'est complétée : la silhouette sans visage n'est plus dans l'asile. Elle est descendue. Là où tout a commencé.\n\nLes cuves. Il faut finir ce que grand-père n'a pas pu finir.";
const WIN2_LINE = "L'eau noire se retire dans le sol, et avec elle ce qui nageait dedans. Le Vestige, privé de son sanctuaire, se dissout lentement — en criant cent voix de patients.\n\nÀ l'aube, tu sors de Saint-Aubin pour de bon. Le carnet de grand-père est terminé.\n\nSur la dernière page, une écriture qui n'est pas la sienne : « Merci, Léa. Ne reviens jamais. »";

// ============================================================
//  HUD & INTERFACE
// ============================================================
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
  $('stamina-fill').style.background = player.exhausted ? '#a41f1f' : (player.stamina < 0.3 ? '#c96a3c' : '#7fae4c');
  if (levelIdx === 0) {
    $('fuses').textContent = `FUSIBLES ${player.fuses} / ${FUSES_NEEDED}`;
  } else {
    $('fuses').textContent = `VANNES ${player.valvesOpened} / ${VALVES_NEEDED}`;
  }
  $('carnet-count').textContent = `CARNET ${notesFound.length} / ${NOTES.length}`;
  $('ammo').textContent = activeWeapon === 'shotgun'
    ? `CARTOUCHES ${shotgunRig.mag} + ${shotgunRig.reserve}`
    : `MUNITIONS ${gunRig.mag} + ${gunRig.reserve}`;
}

// ---------- Minimap ----------
let minimapCv = null, minimapCtx = null;
const MINIMAP_KIND_COLORS = { fuse: '#4ce05a', battery: '#e0c94c', ammo: '#e08a3c', note: '#5a8fd9', key: '#ffd24a' };
function drawMinimap() {
  if (!minimapCv) {
    minimapCv = $('minimap');
    if (!minimapCv) return;
    minimapCtx = minimapCv.getContext('2d');
  }
  if (!minimapCv.classList.contains('on')) minimapCv.classList.add('on');
  const ctx = minimapCtx;
  const W = minimapCv.width, H = minimapCv.height;
  ctx.clearRect(0, 0, W, H);
  const L = MAPS[levelIdx];
  const s = Math.min(W / COLS, H / ROWS);
  const ox = (W - s * COLS) / 2, oy = (H - s * ROWS) / 2;
  const X = c => ox + (c + 0.5) * s, Z = r => oy + (r + 0.5) * s;
  ctx.fillStyle = 'rgba(52,56,58,0.9)';
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (L.map[r][c] === '#') ctx.fillRect(ox + c * s, oy + r * s, s + 0.5, s + 0.5);
  }
  if (exitCell) {
    ctx.fillStyle = '#3fae5a';
    ctx.fillRect(ox + exitCell.c * s + 1, oy + exitCell.r * s + 1, s - 2, s - 2);
  }
  for (const w of wardrobes) {
    ctx.fillStyle = '#8a6a42';
    ctx.beginPath(); ctx.arc(X(Math.floor(w.x / CELL)), Z(Math.floor(w.z / CELL)), s * 0.34, 0, 7); ctx.fill();
  }
  for (const p of crawlCells) {
    ctx.fillStyle = '#9a9a8a';
    ctx.beginPath(); ctx.arc(X(p.c), Z(p.r), s * 0.3, 0, 7); ctx.fill();
  }
  if (shotgunCrate && !shotgunCrate.opened) {
    ctx.fillStyle = '#d9a03c';
    const bx = X(Math.floor(shotgunCrate.x / CELL)), bz = Z(Math.floor(shotgunCrate.z / CELL));
    ctx.fillRect(bx - s * 0.32, bz - s * 0.32, s * 0.64, s * 0.64);
  }
  for (const d of lockedDoors) {
    ctx.fillStyle = '#d94848';
    ctx.fillRect(X(d.c) - s * 0.36, Z(d.r) - s * 0.36, s * 0.72, s * 0.72);
    ctx.fillStyle = d.locked ? '#ffe9a8' : '#7fd97f';
    ctx.beginPath(); ctx.arc(X(d.c), Z(d.r), s * 0.14, 0, 7); ctx.fill();
  }
  for (const b of barricades) {
    if (b.removed) continue;
    ctx.strokeStyle = '#c9a06a'; ctx.lineWidth = Math.max(1.5, s * 0.16);
    const bx = X(b.c), bz = Z(b.r), rr = s * 0.32;
    ctx.beginPath(); ctx.moveTo(bx - rr, bz - rr); ctx.lineTo(bx + rr, bz + rr);
    ctx.moveTo(bx + rr, bz - rr); ctx.lineTo(bx - rr, bz + rr); ctx.stroke();
  }
  for (const it of items) {
    if (it.taken) continue;
    ctx.fillStyle = MINIMAP_KIND_COLORS[it.kind] || '#ffffff';
    ctx.beginPath(); ctx.arc(X(Math.floor(it.mesh.position.x / CELL)), Z(Math.floor(it.mesh.position.z / CELL)), s * 0.26, 0, 7); ctx.fill();
  }
  for (const v of valves) {
    if (v.opened) continue;
    ctx.fillStyle = '#54d8d8';
    ctx.beginPath(); ctx.arc(X(v.c), Z(v.r), s * 0.3, 0, 7); ctx.fill();
  }
  for (const m of monsters) {
    if (!m.alive) continue;
    ctx.fillStyle = m.type === 'vestige' ? '#e03434' : m.type === 'watcher' ? '#dfe6ff' : '#d99a2b';
    ctx.beginPath(); ctx.arc(X(Math.floor(m.x / CELL)), Z(Math.floor(m.z / CELL)), s * 0.36, 0, 7); ctx.fill();
  }
  const px = ox + (player.x / CELL) * s, pz = oy + (player.z / CELL) * s;
  const ang = Math.atan2(-Math.sin(player.yaw), Math.cos(player.yaw));
  ctx.save();
  ctx.translate(px, pz); ctx.rotate(ang);
  ctx.fillStyle = '#e8d44c'; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.62); ctx.lineTo(s * 0.42, s * 0.46); ctx.lineTo(0, s * 0.22); ctx.lineTo(-s * 0.42, s * 0.46);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

// Plein écran
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(() => {});
}
$('fs-btn').addEventListener('click', toggleFullscreen);

// États
let running = false, locked = false;
let lastZone = -1;
let noteOpen = false, journalOpen = false, prologueOpen = false;
let scareTimer = 0, killer = null;
function show(id) { $(id).classList.remove('hidden'); }
function hide(id) { $(id).classList.add('hidden'); }
function uiPaused() { return noteOpen || journalOpen || prologueOpen; }
function showPause() { if (!uiPaused()) show('pause-screen'); }
function resume() {
  hide('pause-screen');
  grabControls();
}
function lockPointer() {
  try {
    const p = renderer.domElement.requestPointerLock && renderer.domElement.requestPointerLock();
    if (p && p.catch) p.catch(() => {});
  } catch (err) {}
}

// Note modal
function openNote(idx) {
  noteOpen = true;
  paperSound();
  $('note-title').textContent = NOTES[idx].title;
  $('note-body').textContent = NOTES[idx].text;
  show('note-modal');
  if (locked) document.exitPointerLock();
}
$('note-close').addEventListener('click', () => {
  noteOpen = false;
  hide('note-modal');
  if (running && !isTouch) lockPointer();
});

// Carnet
function renderJournal() {
  const ul = $('journal-list');
  ul.innerHTML = '';
  NOTES.forEach((n, i) => {
    const li = document.createElement('li');
    if (notesFound.includes(i)) {
      li.textContent = '▸ ' + n.title;
      li.className = 'found';
      li.addEventListener('click', () => { journalOpen = false; hide('journal'); openNote(i); });
    } else {
      li.textContent = '— page non trouvée —';
      li.className = 'missing';
    }
    ul.appendChild(li);
  });
}
function openJournal() {
  if (!running || !player.alive || player.won) return;
  journalOpen = true;
  renderJournal();
  show('journal');
  if (locked) document.exitPointerLock();
}
function closeJournal() {
  journalOpen = false;
  hide('journal');
  if (running && !isTouch && !uiPaused()) lockPointer();
}
$('journal-close').addEventListener('click', closeJournal);
$('journal-btn').addEventListener('click', () => {
  if (journalOpen) closeJournal();
  else openJournal();
});

// ============================================================
//  CONTRÔLES CLAVIER / SOURIS
// ============================================================
const keys = {};
function unlockAudio() {
  if (AC && AC.state === 'suspended') AC.resume().catch(() => {});
}
document.addEventListener('pointerdown', unlockAudio, true);
document.addEventListener('touchstart', unlockAudio, true);
document.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (!running) return;
  if (e.code === 'KeyR') tryReload();
  if (e.code === 'KeyE') tryInteract();
  if (e.code === 'KeyX') switchWeapon();
  if (e.code === 'KeyJ') {
    if (noteOpen) return;
    if (journalOpen) closeJournal();
    else openJournal();
  }
  if (e.code === 'Escape' && (noteOpen || journalOpen)) {
    noteOpen = journalOpen = false;
    hide('note-modal'); hide('journal');
  }
});
document.addEventListener('keyup', e => { keys[e.code] = false; });
renderer.domElement.addEventListener('mousedown', e => {
  if (e.button === 0 && running && !isTouch && locked && !uiPaused()) shoot();
});
renderer.domElement.addEventListener('click', () => { if (running && !isTouch && !locked && !uiPaused()) lockPointer(); });
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === renderer.domElement;
  if (!locked && running && player.alive && !player.won && !isTouch && !uiPaused()) showPause();
});
document.addEventListener('mousemove', e => {
  if (!locked) return;
  player.yaw -= e.movementX * 0.0022;
  player.pitch -= e.movementY * 0.0022;
  player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch));
});

// ============================================================
//  CONTRÔLES TACTILES
// ============================================================
let joyId = null, joyCx = 0, joyCy = 0;
const joy = $('joystick'), knob = $('joy-knob');
function setKnob(t) {
  let dx = t.clientX - joyCx, dy = t.clientY - joyCy;
  const max = 46, d = Math.hypot(dx, dy);
  if (d > max) { dx = dx / d * max; dy = dy / d * max; }
  knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  input.strafe = dx / max;
  input.fwd = -dy / max;
  // sprint : pousser le joystick à fond vers l'avant
  input.sprint = d > 40 && (-dy / max) > 0.7 && Math.abs(dx / max) < 0.65;
}
joy.addEventListener('pointerdown', e => {
  e.preventDefault();
  joyId = e.pointerId;
  const r = joy.getBoundingClientRect();
  joyCx = r.left + r.width / 2; joyCy = r.top + r.height / 2;
  if (joy.setPointerCapture) { try { joy.setPointerCapture(e.pointerId); } catch (err) {} }
  setKnob(e);
});
joy.addEventListener('pointermove', e => {
  if (e.pointerId !== joyId) return;
  e.preventDefault();
  setKnob(e);
});
['pointerup', 'pointercancel'].forEach(ev => joy.addEventListener(ev, e => {
  if (e.pointerId !== joyId) return;
  joyId = null; input.strafe = 0; input.fwd = 0; input.sprint = false;
  knob.style.transform = 'translate(-50%,-50%)';
}));
joy.addEventListener('touchstart', e => {
  e.preventDefault();
  const t = e.changedTouches[0];
  joyId = t.identifier;
  const r = joy.getBoundingClientRect();
  joyCx = r.left + r.width / 2; joyCy = r.top + r.height / 2;
  setKnob(t);
}, { passive: false });
joy.addEventListener('touchmove', e => {
  e.preventDefault();
  for (const t of e.changedTouches) if (t.identifier === joyId) setKnob(t);
}, { passive: false });
['touchend', 'touchcancel'].forEach(ev => joy.addEventListener(ev, e => {
  for (const t of e.changedTouches) if (t.identifier === joyId) {
    joyId = null; input.strafe = 0; input.fwd = 0; input.sprint = false;
    knob.style.transform = 'translate(-50%,-50%)';
  }
}, { passive: false }));

let lookId = null, lookX = 0, lookY = 0, tapT = 0, tapMoved = 0;
renderer.domElement.addEventListener('touchstart', e => {
  if (lookId === null) {
    const t = e.changedTouches[0];
    lookId = t.identifier; lookX = t.clientX; lookY = t.clientY;
    tapT = performance.now(); tapMoved = 0;
  }
}, { passive: true });
renderer.domElement.addEventListener('touchmove', e => {
  for (const t of e.changedTouches) if (t.identifier === lookId) {
    tapMoved = Math.max(tapMoved, Math.hypot(t.clientX - lookX, t.clientY - lookY));
    player.yaw -= (t.clientX - lookX) * 0.005;
    player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch - (t.clientY - lookY) * 0.005));
    lookX = t.clientX; lookY = t.clientY;
  }
}, { passive: true });
['touchend', 'touchcancel'].forEach(ev => renderer.domElement.addEventListener(ev, e => {
  for (const t of e.changedTouches) if (t.identifier === lookId) {
    lookId = null;
    if (ev === 'touchend' && performance.now() - tapT < 230 && tapMoved < 14) shoot();
  }
}, { passive: true }));

function tapBtn(el, fn) {
  let last = 0;
  const go = e => {
    e.preventDefault(); e.stopPropagation();
    const now = performance.now();
    if (now - last < 350) return;
    last = now; fn();
  };
  el.addEventListener('pointerdown', go);
  el.addEventListener('touchstart', go, { passive: false });
  el.addEventListener('click', go);
}
function bindHold(el, fn) {
  const down = e => { e.preventDefault(); el.classList.add('on'); fn(true); };
  const up = e => { e.preventDefault(); el.classList.remove('on'); fn(false); };
  el.addEventListener('pointerdown', down);
  el.addEventListener('touchstart', down, { passive: false });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => el.addEventListener(ev, up));
  ['touchend', 'touchcancel'].forEach(ev => el.addEventListener(ev, up, { passive: false }));
}
tapBtn($('btn-crouch'), () => {
  input.crouch = !input.crouch;
  $('btn-crouch').classList.toggle('on', input.crouch);
});
tapBtn($('btn-use'), () => tryInteract());
bindHold($('btn-use'), v => { input.useHeld = v; });
tapBtn($('btn-weapon'), () => switchWeapon());
tapBtn($('btn-pause'), () => { if (running) showPause(); });

// ============================================================
//  MENUS / PROLOGUE / FLUX DE JEU
// ============================================================
let prologuePage = 0;

function updateMenuButtons() {
  $('level2-btn').textContent = save.unlocked2 ? 'LES CUVES — SOUS-SOL' : 'LES CUVES — VERROUILLÉ';
  $('level2-btn').style.opacity = save.unlocked2 ? 1 : 0.4;
  $('hard-btn').textContent = 'DIFFICILE : ' + (save.hard ? 'OUI' : 'NON');
}
$('start-btn').addEventListener('click', () => { enterLevel(0); });
$('level2-btn').addEventListener('click', () => {
  if (!save.unlocked2) { toast('Termine d\'abord la Nuit 13.', 2500); return; }
  enterLevel(1);
});
$('hard-btn').addEventListener('click', () => {
  save.hard = !save.hard;
  persist();
  updateMenuButtons();
});

async function enterLevel(idx) {
  hide('menu');
  initAudio();
  await ensureModels(7000);
  startRun(idx);
  if (idx === 0) {
    prologueOpen = true;
    prologuePage = 0;
    showProloguePage();
    show('prologue');
  } else {
    startCinematic();
    grabControls();
  }
}
function showProloguePage() {
  $('prologue-page').textContent = PROLOGUE[prologuePage].page;
  $('prologue-text').textContent = PROLOGUE[prologuePage].text;
  $('prologue-next').textContent = prologuePage === PROLOGUE.length - 1 ? 'ENTRER DANS L\'ASILE' : 'SUIVANT';
}
let lastPrologueAdv = 0;
function advancePrologue() {
  const now = performance.now();
  if (now - lastPrologueAdv < 450) return;
  lastPrologueAdv = now;
  prologuePage++;
  if (prologuePage < PROLOGUE.length) { showProloguePage(); return; }
  prologueOpen = false;
  hide('prologue');
  lockOrNot();
}
$('prologue-next').addEventListener('click', e => { e.stopPropagation(); advancePrologue(); });
$('prologue').addEventListener('click', () => { if (prologueOpen) advancePrologue(); });
function grabControls() {
  try {
    if (isTouch) {
      if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
    } else lockPointer();
  } catch (err) {}
}
function lockOrNot() {
  grabControls();
  startCinematic();
}

$('resume-btn').addEventListener('click', resume);
{ // v15 : passer la cinématique
  const sk = document.getElementById('cine-skip');
  if (sk) sk.addEventListener('click', (e) => { e.stopPropagation(); endCinematic(); });
  window.addEventListener('keydown', (e) => {
    if (cine && cine.active && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); endCinematic(); }
  });
}
$('retry-btn').addEventListener('click', () => location.reload());
$('win-again').addEventListener('click', () => location.reload());
$('win-next').addEventListener('click', () => {
  hide('win-screen');
  initAudio();
  startRun(1);
  startCinematic();
  grabControls();
});

function startRun(idx) {
  buildLevel(idx);
  player.x = cellCenterX(spawnCell.c);
  player.z = cellCenterZ(spawnCell.r);
  player.yaw = Math.PI; player.pitch = 0;
  player.stamina = 1; player.battery = 1; player.battWarned = false;
  player.exhausted = false; player.regenDelay = 0;
  player.fuses = 0; player.valvesOpened = 0;
  player.keyIds = {};
  player.hidden = false; player.hideW = null;
  { const ov = $('hide-overlay'); if (ov) ov.classList.remove('active'); }
  stopSample('breath');
  player.alive = true; player.won = false;
  gunRig.mag = gunRig.magSize; gunRig.reserve = idx === 0 ? 7 : Math.max(gunRig.reserve, 7);
  gunRig.reloading = 0; gunRig.recoil = 0;
  exitDoorMoving = false;
  lastZone = -1; pullAcc = 0;
  if (idx === 0) {
    shotgunRig.owned = false; shotgunRig.mag = shotgunRig.magSize; shotgunRig.reserve = 6;
    shotgunRig.reloading = 0; shotgunRig.cooldown = 0; shotgunRig.recoil = 0;
    activeWeapon = 'pistol';
    if (gunGroup) gunGroup.visible = true;
    if (shotgunGroup) shotgunGroup.visible = false;
    const wb = document.getElementById('btn-weapon');
    if (wb) wb.style.display = 'none';
  }
  scareTimer = 0; killer = null;
  if (idx === 0) {
    spawnMonster('vestige', 12);
    if (isHard()) spawnWatcher(14);
  } else {
    spawnEffroi(9);
    spawnWatcher(12);
    buildValves();
  }
  $('objective').textContent = idx === 0
    ? 'Trouve les 4 fusibles du bloc sécurité pour ouvrir la porte de sortie. Les armoires peuvent te cacher de lui.'
    : 'Ouvre les 3 vannes, puis rejoins la bonde. L\'Effroi n\'avance que quand tu ne le regardes PAS (4 balles). Le Veilleur, lui, ne bouge que quand tu LE regardes. Les salles sont sûres.';
  if (cine && cine.active) endCinematic();
  buildSonar();
  running = true;
  updateHUD();
}

function die() {
  player.alive = false;
  stopSample('breath');
  if (!playSample('jumpscare', { vol: 0.85, duration: 3 })) scream();
  else playSample('scream', { vol: 0.4, rate: 0.7 });
  $('bloodflash').style.opacity = 1;
  if (locked) document.exitPointerLock();
  scareTimer = 1.2;
}
function afterDeath() {
  $('bloodflash').style.opacity = 0;
  running = false;
  $('death-line').textContent = DEATH_LINES[Math.floor(Math.random() * DEATH_LINES.length)];
  show('death-screen');
}
function winLevel() {
  player.won = true;
  running = false;
  if (locked) document.exitPointerLock();
  if (AC) {
    const o = AC.createOscillator(); o.type = 'triangle'; o.frequency.value = 220;
    const g = AC.createGain(); g.gain.value = 0.08;
    o.connect(g); g.connect(master); o.start(); o.stop(AC.currentTime + 0.6);
  }
  save.wins++;
  if (levelIdx === 0) {
    save.unlocked2 = true;
    $('win-title').textContent = 'NUIT 13 — SURVÉCUE';
    $('win-sub').textContent = '— MAIS L\'HISTOIRE CONTINUE —';
    $('win-line').textContent = WIN1_LINE;
    $('win-next').classList.remove('hidden');
  } else {
    $('win-title').textContent = 'SAINT-AUBIN — LIBÉRÉ';
    $('win-sub').textContent = '— FIN —';
    $('win-line').textContent = WIN2_LINE;
    $('win-next').classList.add('hidden');
  }
  persist();
  show('win-screen');
}

// Interaction (vannes)
function nearestValve() {
  let best = null, bestD = 1.8;
  for (const v of valves) {
    if (v.opened) continue;
    const d = Math.hypot(v.mesh.position.x - player.x, v.mesh.position.z - player.z);
    if (d < bestD) { bestD = d; best = v; }
  }
  return best;
}
function tryInteract() {
  if (!running || player.alive === false || player.won || uiPaused()) return;
  if (player.hidden) { unhidePlayer(); return; }
  const w = nearestWardrobe();
  if (w) { hidePlayer(w); return; }
  const cr = nearestCrate();
  if (cr) { openCrate(cr); return; }
  const drr = nearestDoor();
  if (drr) { interactDoor(drr); return; }
  const v = nearestValve();
  if (v) {
    v.opened = true;
    v.anim = 1;
    valveSound();
    player.valvesOpened++;
    whisper();
    toast(VALVE_BEATS[player.valvesOpened - 1], 6000);
    updateHUD();
  }
}

// ============================================================
//  v15 : DÉTECTEUR SONAR (main gauche) — indique si un monstre est proche ou loin
// ============================================================
let sonarGroup = null, sonarTex = null, sonarCtx = null, sonarAcc = 1, sonarBeepAcc = 0;
function buildSonar() {
  if (sonarGroup) return;
  sonarGroup = new THREE.Group();
  const shell = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.095, 0.035),
    new THREE.MeshStandardMaterial({ color: 0x1c1e20, roughness: 0.6, metalness: 0.5 })
  );
  sonarGroup.add(shell);
  const rim = new THREE.Mesh(
    new THREE.BoxGeometry(0.155, 0.1, 0.008),
    new THREE.MeshStandardMaterial({ color: 0x0c0d0e, roughness: 0.8 })
  );
  rim.position.z = 0.014;
  sonarGroup.add(rim);
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 160;
  sonarCtx = cv.getContext('2d');
  sonarTex = new THREE.CanvasTexture(cv);
  if (sonarTex.colorSpace !== undefined) sonarTex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.128, 0.078),
    new THREE.MeshBasicMaterial({ map: sonarTex })
  );
  screen.position.z = 0.02;
  sonarGroup.add(screen);
  sonarGroup.position.set(-0.26, -0.24, -0.42);
  sonarGroup.rotation.set(0.2, 0.44, -0.07);
  camera.add(sonarGroup);
}
function drawSonar(t) {
  if (!sonarCtx) return;
  const ctx = sonarCtx, W = 256, H = 160;
  ctx.fillStyle = '#03140b';
  ctx.fillRect(0, 0, W, H);
  const cx = W / 2, cy = H * 0.62, R = 66;
  ctx.strokeStyle = 'rgba(60,220,120,0.25)';
  ctx.lineWidth = 1;
  for (const rr of [R, R * 0.66, R * 0.33]) { ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke(); }
  // balayage rotatif
  const ang = t * 2.4;
  for (let i = 0; i < 14; i++) {
    const a = ang - i * 0.05;
    ctx.strokeStyle = `rgba(70,255,140,${(0.30 * (1 - i / 14)).toFixed(3)})`;
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    ctx.stroke();
  }
  // blips des monstres : angle relatif + distance
  const sy = Math.sin(player.yaw), cyw = Math.cos(player.yaw);
  for (const m of monsters) {
    if (!m.alive) continue;
    const dx = m.x - player.x, dz = m.z - player.z;
    const d = Math.hypot(dx, dz);
    const relR = dx * cyw - dz * sy;   // composante droite
    const relF = -dx * sy - dz * cyw;  // composante avant
    let bx = (relR / 24) * R, by = -(relF / 24) * R;
    const bd = Math.hypot(bx, by);
    if (bd > R) { bx *= R / bd; by *= R / bd; }
    const heat = Math.max(0, 1 - d / 24);
    ctx.fillStyle = d < 8 ? `rgba(255,60,50,${(0.5 + heat * 0.5).toFixed(2)})`
      : d < 16 ? `rgba(255,170,40,${(0.4 + heat * 0.5).toFixed(2)})`
      : 'rgba(90,255,150,0.55)';
    const p = 2.4 + heat * 2.6 + (Math.sin(t * 6 + (m.phase || 0)) > 0.6 ? 1.2 : 0);
    ctx.beginPath(); ctx.arc(cx + bx, cy + by, p, 0, Math.PI * 2); ctx.fill();
  }
  // v16 : blips des objets — CYAN en losange (objectifs) / blanc en pointe (utilitaires), distincts des monstres
  const sy2 = Math.sin(player.yaw), cy2 = Math.cos(player.yaw);
  const itemBlip = (wx, wz, style) => {
    const dx = wx - player.x, dz = wz - player.z;
    const relR = dx * cy2 - dz * sy2, relF = -dx * sy2 - dz * cy2;
    let bx = (relR / 30) * R, by = -(relF / 30) * R;
    const bd = Math.hypot(bx, by);
    if (bd > R) { bx *= R / bd; by *= R / bd; }
    ctx.save(); ctx.translate(cx + bx, cy + by);
    if (style === 'obj') {
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = 'rgba(110,235,255,0.85)';
      ctx.fillRect(-2.6, -2.6, 5.2, 5.2);
      ctx.strokeStyle = 'rgba(200,250,255,0.5)';
      ctx.strokeRect(-2.6, -2.6, 5.2, 5.2);
    } else {
      ctx.fillStyle = 'rgba(210,240,255,0.55)';
      ctx.beginPath(); ctx.arc(0, 0, 1.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  };
  for (const it of items) {
    if (it.taken || !it.mesh) continue;
    if (it.kind === 'fuse' || it.kind === 'key') itemBlip(it.mesh.position.x, it.mesh.position.z, 'obj');
    else if (it.kind === 'battery' || it.kind === 'ammo') itemBlip(it.mesh.position.x, it.mesh.position.z, 'util');
  }
  for (const v of valves) if (v && !v.opened && v.mesh) itemBlip(v.mesh.position.x, v.mesh.position.z, 'obj');
  // toi, au centre
  ctx.fillStyle = '#b9ffe0';
  ctx.beginPath(); ctx.moveTo(cx, cy - 5); ctx.lineTo(cx - 3.5, cy + 4); ctx.lineTo(cx + 3.5, cy + 4);
  ctx.closePath(); ctx.fill();
  // liseré danger
  let nd = Infinity;
  for (const m of monsters) if (m.alive) { const d = Math.hypot(m.x - player.x, m.z - player.z); if (d < nd) nd = d; }
  ctx.strokeStyle = nd < 6 ? 'rgba(255,40,40,0.85)' : 'rgba(60,220,120,0.5)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, W - 3, H - 3);
  ctx.lineWidth = 1;
  if (sonarTex) sonarTex.needsUpdate = true;
}
function updateSonar(dt, t) {
  if (!sonarGroup) buildSonar();
  sonarGroup.position.y = -0.24 + Math.abs(Math.sin(bobT)) * 0.006;
  sonarAcc += dt;
  if (sonarAcc > 0.1) { sonarAcc = 0; drawSonar(t); }
  // bips : intervalle selon la distance du monstre le plus proche (indépendant de la pile)
  let nd = Infinity;
  for (const m of monsters) if (m.alive) { const d = Math.hypot(m.x - player.x, m.z - player.z); if (d < nd) nd = d; }
  if (nd < Infinity) {
    sonarBeepAcc += dt;
    const interval = Math.max(0.15, Math.min(1.5, nd / 8));
    if (sonarBeepAcc > interval) {
      sonarBeepAcc = 0;
      if (AC) {
        const o = AC.createOscillator(); o.type = 'sine'; o.frequency.value = nd < 8 ? 1500 : 1150;
        const g = AC.createGain();
        g.gain.setValueAtTime(Math.max(0.04, Math.min(0.12, 0.13 - nd * 0.004)), AC.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + 0.06);
        o.connect(g); g.connect(master);
        o.start(); o.stop(AC.currentTime + 0.07);
      }
    }
  } else sonarBeepAcc = 0;
}

// ============================================================
//  v15 : CINÉMATIQUES À LA 1ère PERSONNE (dolly lent + sous-titres + letterbox)
// ============================================================
let cine = null;
const CINE_LIB = [
  [ // Nuit 13
    { dur: 8.5, mv: 3.2, dyaw: 0.10, pitch: -0.02, text: "Nuit 13. Asile Saint-Aubin, fermé depuis 1974." },
    { dur: 7.5, mv: 1.8, dyaw: -0.26, pitch: 0.04, text: "Le protocole ÉCHO y a « extrait » la peur de quarante patients." },
    { dur: 7.0, mv: 0.6, dyaw: 0.42, pitch: -0.01, text: "Un seul n'a jamais été retrouvé." },
    { dur: 5.5, mv: 0.0, dyaw: -0.24, pitch: 0.0, text: "Quatre fusibles pour la sortie. Ne fais pas de bruit." },
  ],
  [ // Les Cuves
    { dur: 8.5, mv: 3.0, dyaw: -0.12, pitch: -0.03, text: "Sous-sol. Les cuves de Saint-Aubin, encore remplies." },
    { dur: 7.5, mv: 1.8, dyaw: 0.30, pitch: 0.05, text: "Ici, deux choses rôdent. Une que tu figes en la regardant..." },
    { dur: 7.0, mv: 0.6, dyaw: -0.40, pitch: -0.02, text: "...et une qui ne bouge QUE quand tu la regardes." },
    { dur: 5.5, mv: 0.0, dyaw: 0.22, pitch: 0.0, text: "Trois vannes. Puis la bonde. Bonne chance." },
  ],
];
function startCinematic() {
  if (cine && cine.active) return;
  const steps = CINE_LIB[Math.min(levelIdx, 1)];
  let cm = 0, cy = player.yaw;
  const built = steps.map(s => {
    const a = { mv0: cm, mv1: cm + s.mv, y0: cy, y1: cy + s.dyaw, pitch: s.pitch || 0, dur: s.dur, text: s.text };
    cm += s.mv; cy += s.dyaw;
    return a;
  });
  cine = { active: true, t: 0, bx: player.x, bz: player.z, baseYaw: player.yaw, steps: built };
  document.body.classList.add('cine');
  const el = document.getElementById('cinematic');
  if (el) el.classList.add('on');
  creak();
  whisper();
}
function endCinematic() {
  if (!cine) return;
  cine.active = false;
  document.body.classList.remove('cine');
  const el = document.getElementById('cinematic');
  if (el) el.classList.remove('on');
  const sub = document.getElementById('cine-sub');
  if (sub) sub.textContent = '';
  player.x = cine.bx; player.z = cine.bz; player.yaw = cine.baseYaw; player.pitch = 0;
  cine = null;
  toast(levelIdx === 0
    ? 'Quatre fusibles pour la porte de sécurité. Trouve-les avant que lui te trouve...'
    : 'Trois vannes pour vider les cuves. Puis la bonde.', 5000);
}
function updateCinematic(dt, t) {
  if (!cine || !cine.active) return;
  cine.t += dt;
  let acc = 0, st = null, u = 0;
  for (const s of cine.steps) {
    if (cine.t < acc + s.dur) { st = s; u = (cine.t - acc) / s.dur; break; }
    acc += s.dur;
  }
  if (!st) { endCinematic(); return; }
  const e = u * u * (3 - 2 * u); // smoothstep
  const fwd = { x: -Math.sin(cine.baseYaw), z: -Math.cos(cine.baseYaw) };
  const dist = st.mv0 + (st.mv1 - st.mv0) * e;
  const np = collideMove(cine.bx, cine.bz, fwd.x * dist, fwd.z * dist, player.radius);
  player.x = np.x; player.z = np.z;
  player.yaw = cine.baseYaw + (st.y0 - cine.baseYaw) + (st.y1 - st.y0) * e;
  player.pitch = (st.pitch || 0) * Math.sin(e * Math.PI);
  camera.rotation.order = 'YXZ';
  camera.position.set(player.x, EYE_H + Math.sin(cine.t * 1.7) * 0.018, player.z);
  camera.rotation.set(player.pitch, player.yaw, Math.sin(cine.t * 0.9) * 0.004);
  // sous-titre machine à écrire
  const sub = document.getElementById('cine-sub');
  if (sub) {
    const nch = Math.max(0, Math.min(st.text.length, Math.floor((cine.t - acc) * 26)));
    sub.textContent = st.text.slice(0, nch);
  }
  updateSonar(dt, t);
}

// ============================================================
//  v15 : PROPS SUPPLÉMENTAIRES (barils, caisses, perfusions, papiers, graffitis, flaques)
// ============================================================
function buildAtmosProps() {
  const rnd = wardRng(7717 + levelIdx * 3331);
  if (!_metalTex) { _metalTex = grungeTex('#3a3f42', 'rgba(24,20,16,0.55)', 'metal'); _metalTex.repeat.set(1.5, 1.5); }
  if (!_woodTex) { _woodTex = grungeTex('#4a3b28', 'rgba(30,20,10,0.5)', 'wood'); _woodTex.repeat.set(1.2, 1.2); }
  const rustMat = new THREE.MeshStandardMaterial({ color: 0x6e3f2a, roughness: 0.9, metalness: 0.25, map: _metalTex, bumpMap: _metalTex, bumpScale: 0.7 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5a4630, roughness: 0.9, map: _woodTex, bumpMap: _woodTex, bumpScale: 0.6 });
  const paleMat = new THREE.MeshStandardMaterial({ color: 0xb9b4a4, roughness: 0.85 });
  const GRAFF = ['IL NE FAUT PAS DORMIR', 'IL EST ICI', 'NE LE REGARDE PAS', "SORTS D'ICI", 'LES MURS RESPIRENT', '40 - 13 - 40'];
  const cands = floorCells.filter(s => s.ch === '.' && !isBarricadeCell(s.c, s.r) && !isCrawlCell(s.c, s.r)
    && !isDoorCell(s.c, s.r) && !isLockedRoomCell(s.c, s.r) && !isSafeCell(s.c, s.r)
    && spawnCell && (Math.abs(s.c - spawnCell.c) + Math.abs(s.r - spawnCell.r)) > 3);
  for (let i = cands.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = cands[i]; cands[i] = cands[j]; cands[j] = tmp;
  }
  // v16 : props GLB réalistes (CC0) — fauteuils d'attente et vieilles lanternes de rue
  const used = new Set(cands.slice(0, Math.min(15, cands.length)).map(s => s.c + ',' + s.r));
  const rest = cands.filter(s => !used.has(s.c + ',' + s.r));
  const placeGLB = (key, height, idx, opts) => {
    if (idx >= rest.length) return;
    const s = rest[idx];
    const inst = instantiateModel(key, { height, tint: 0xffffff });
    if (!inst) return;
    inst.group.position.set(cellCenterX(s.c) + (rnd() - 0.5) * 0.9, 0, cellCenterZ(s.r) + (rnd() - 0.5) * 0.9);
    inst.group.rotation.y = rnd() * Math.PI * 2;
    if (opts && opts.tilt) inst.group.rotation.z = (rnd() < 0.5 ? -1 : 1) * (0.25 + rnd() * 0.3);
    inst.group.traverse(o => { o.castShadow = o.receiveShadow = true; });
    levelGroup.add(inst.group);
    if (opts && opts.light) {
      const l = new THREE.PointLight(0xffb45e, 0.55, 4.5, 2);
      l.position.set(inst.group.position.x, 1.35, inst.group.position.z);
      levelGroup.add(l);
      flickerLights.push({ light: l, panel: null, base: 0.4 + rnd() * 0.3, t: rnd() * 10 });
    }
  };
  const nChair = Math.min(3 + Math.floor(rnd() * 3), rest.length);
  for (let i = 0; i < nChair; i++) placeGLB('chair', 0.95, i);
  const nLant = Math.min(2 + Math.floor(rnd() * 2), rest.length - nChair);
  for (let i = 0; i < nLant; i++) placeGLB('lantern', 1.9, nChair + i, { tilt: rnd() < 0.6, light: rnd() < 0.6 });
  const n = Math.min(12 + Math.floor(rnd() * 3), cands.length);
  for (let i = 0; i < n; i++) {
    const s = cands[i];
    const cx = cellCenterX(s.c) + (rnd() - 0.5) * 1.2, cz = cellCenterZ(s.r) + (rnd() - 0.5) * 1.2;
    const kind = rnd();
    if (kind < 0.22) { // baril rouillé
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.88, 12), rustMat);
      b.position.set(cx, 0.44, cz);
      if (rnd() < 0.35) { b.rotation.z = Math.PI / 2; b.position.y = 0.3; }
      b.castShadow = b.receiveShadow = true;
      levelGroup.add(b);
    } else if (kind < 0.40) { // pile de caisses
      const g = new THREE.Group();
      const nb = 1 + Math.floor(rnd() * 3);
      for (let k = 0; k < nb; k++) {
        const sz = 0.5 + rnd() * 0.15;
        const box = new THREE.Mesh(new THREE.BoxGeometry(sz, sz, sz), woodMat);
        box.position.set((rnd() - 0.5) * 0.15, sz / 2 + k * sz * 0.9, (rnd() - 0.5) * 0.15);
        box.rotation.y = rnd() * Math.PI;
        g.add(box);
      }
      g.position.set(cx, 0, cz);
      g.traverse(o => { o.castShadow = o.receiveShadow = true; });
      levelGroup.add(g);
    } else if (kind < 0.55) { // perfusion IV (souvent renversée)
      const g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.7, 6), rustMat);
      pole.position.y = 0.85; g.add(pole);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.03, 10), rustMat);
      foot.position.y = 0.015; g.add(foot);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.02, 0.02), rustMat);
      cross.position.y = 1.68; g.add(cross);
      const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.16, 4, 8), paleMat);
      bag.position.set(0.12, 1.5, 0); g.add(bag);
      g.position.set(cx, 0, cz);
      g.rotation.y = rnd() * Math.PI * 2;
      if (rnd() < 0.4) { g.rotation.z = Math.PI / 2 - 0.15; g.position.y = 0.25; }
      g.traverse(o => { o.castShadow = true; });
      levelGroup.add(g);
    } else if (kind < 0.70) { // pile de papiers éparpillés
      const g = new THREE.Group();
      const nP = 4 + Math.floor(rnd() * 5);
      for (let k = 0; k < nP; k++) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.004, 0.29), paleMat);
        p.position.set((rnd() - 0.5) * 0.9, 0.004 + k * 0.006, (rnd() - 0.5) * 0.9);
        p.rotation.y = (rnd() - 0.5) * 0.9;
        g.add(p);
      }
      g.position.set(cx, 0, cz);
      levelGroup.add(g);
    } else if (kind < 0.86) { // flaque de sang
      const cv = document.createElement('canvas'); cv.width = cv.height = 128;
      const c2 = cv.getContext('2d');
      const gr = c2.createRadialGradient(64, 64, 6, 64, 64, 62);
      gr.addColorStop(0, 'rgba(70,6,6,0.9)');
      gr.addColorStop(0.7, 'rgba(48,4,4,0.75)');
      gr.addColorStop(1, 'rgba(30,2,2,0)');
      c2.fillStyle = gr; c2.fillRect(0, 0, 128, 128);
      for (let k = 0; k < 7; k++) {
        c2.fillStyle = 'rgba(60,5,5,0.8)';
        c2.beginPath(); c2.arc(20 + rnd() * 88, 20 + rnd() * 88, 2 + rnd() * 5, 0, Math.PI * 2); c2.fill();
      }
      const tx = new THREE.CanvasTexture(cv);
      if (tx.colorSpace !== undefined) tx.colorSpace = THREE.SRGBColorSpace;
      const dec = new THREE.Mesh(
        new THREE.PlaneGeometry(1.1 + rnd() * 0.8, 1.1 + rnd() * 0.8),
        new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false })
      );
      dec.rotation.x = -Math.PI / 2;
      dec.rotation.z = rnd() * Math.PI * 2;
      dec.position.set(cx, 0.015 + i * 0.0004, cz);
      levelGroup.add(dec);
    } else { // graffitis muraux
      const txt = GRAFF[Math.floor(rnd() * GRAFF.length)];
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 192;
      const c2 = cv.getContext('2d');
      c2.font = 'bold 52px "Courier New", monospace';
      c2.textAlign = 'center'; c2.textBaseline = 'middle';
      c2.save();
      c2.translate(256, 96);
      c2.rotate((rnd() - 0.5) * 0.12);
      c2.fillStyle = 'rgba(120,14,10,0.92)';
      c2.fillText(txt, 0, 0);
      c2.fillStyle = 'rgba(90,10,8,0.5)';
      for (let k = 0; k < 14; k++) c2.fillRect(-240 + rnd() * 480, -80 + rnd() * 160, 3 + rnd() * 14, 2 + rnd() * 4);
      c2.restore();
      const tx = new THREE.CanvasTexture(cv);
      if (tx.colorSpace !== undefined) tx.colorSpace = THREE.SRGBColorSpace;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!isSolidCell(s.c + dc, s.r + dr)) continue;
        const pl = new THREE.Mesh(
          new THREE.PlaneGeometry(1.9, 0.72),
          new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false })
        );
        pl.position.set(
          cellCenterX(s.c) + dc * (CELL / 2 - 0.03),
          1.65 + rnd() * 0.25,
          cellCenterZ(s.r) + dr * (CELL / 2 - 0.03)
        );
        pl.rotation.y = dc === 1 ? -Math.PI / 2 : dc === -1 ? Math.PI / 2 : dr === 1 ? Math.PI : 0;
        levelGroup.add(pl);
        break;
      }
    }
  }
}

// ============================================================
//  BOUCLE PRINCIPALE
// ============================================================
const clock = new THREE.Clock();
let msgCooldown = 0, breathAcc = 0, battBeepAcc = 0, exitDoorMoving = false, pullAcc = 0;
let leanCur = 0;
let ambientTimer = 8;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (dust) dust.position.y = Math.sin(t * 0.13) * 0.12;
  for (const h of hangLamps) h.g.rotation.z = Math.sin(t * 0.7 + h.swingT) * h.swing * 0.25;
  if (sonarGroup) sonarGroup.visible = running && player.alive && !player.won;
  for (const f of flickerLights) {
    const flick = (Math.sin(t * 13 + f.t) > 0.92 || Math.sin(t * 47 + f.t * 3) > 0.97) ? 0.1 : 1;
    const v = f.base * flick;
    f.light.intensity = v;
    if (f.panel) f.panel.material.emissiveIntensity = v * 1.6;
  }

  // animation d'ouverture des portes déverrouillées (1,1 s, ease smoothstep)
  for (const d of lockedDoors) {
    if (d.locked || !d.pivot || d.animT >= 1) continue;
    d.animT = Math.min(1, d.animT + dt / 1.1);
    const e = d.animT * d.animT * (3 - 2 * d.animT);
    d.pivot.rotation.y = d.openDelta * e;
  }

  if (running && player.alive && !player.won && !uiPaused() && cine && cine.active) {
    updateCinematic(dt, t);
  } else if (running && player.alive && !player.won && !uiPaused()) {
    let mvF = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0) + input.fwd;
    let mvR = (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0) + input.strafe;
    mvF = Math.max(-1, Math.min(1, mvF));
    mvR = Math.max(-1, Math.min(1, mvR));
    // accroupissement forcé dans un passage bas + relève AUTO à la sortie
    const inCrawl = isCrawlCell(Math.floor(player.x / CELL), Math.floor(player.z / CELL));
    player.crouch = input.crouch || !!keys['KeyC'] || inCrawl;
    if (player.wasCrawl && !inCrawl && !keys['KeyC']) {
      // sortie du passage : on se relève tout seul (l'intention d'accroupi ne colle pas)
      input.crouch = false;
      const bc = $('btn-crouch'); if (bc) bc.classList.remove('on');
      player.crouch = false;
    }
    player.wasCrawl = inCrawl;
    const sprintKey = input.sprint || keys['ShiftLeft'] || keys['ShiftRight'];
    if (player.stamina <= 0.001) player.exhausted = true;
    if (player.exhausted && player.stamina >= 0.4) player.exhausted = false;
    const wantSprint = sprintKey && mvF > 0.1 && !player.crouch && !player.exhausted;
    const sprinting = wantSprint && player.stamina > 0.001;
    const speed = player.crouch ? player.crouchSpeed : (sprinting ? player.sprintSpeed : player.walkSpeed * (player.exhausted ? 0.82 : 1));

    if ((mvF || mvR) && !player.hidden) {
      const len = Math.hypot(mvF, mvR);
      const nf = mvF / len, nr = mvR / len;
      const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
      const dx = (nr * cos - nf * sin) * speed * dt;
      const dz = (-nr * sin - nf * cos) * speed * dt;
      const np = collideMove(player.x, player.z, dx, dz, player.radius);
      player.x = np.x; player.z = np.z;

      bobT += speed * dt * 1.6;
      player.stepAcc += speed * dt;
      if (player.stepAcc > (sprinting ? 1.6 : 1.9)) {
        player.stepAcc = 0;
        footstep(player.crouch ? 0.03 : sprinting ? 0.12 : 0.06, sprinting ? 300 : 420);
      }
    }
    // passage bas devant soi sans être accroupi
    if ((mvF || mvR) && msgCooldown <= 0 && !player.crouch) {
      const fc = worldToCellX(player.x - Math.sin(player.yaw) * 0.95);
      const fr = worldToCellZ(player.z - Math.cos(player.yaw) * 0.95);
      if (isCrawlCell(fc, fr)) { toast('Passage bas — accroupis-toi pour t\'y glisser.', 2600); msgCooldown = 2.5; }
    }
    if (sprinting) {
      player.stamina = Math.max(0, player.stamina - dt * (0.22 + (1 - player.stamina) * 0.12));
      player.regenDelay = 0.9;
    } else {
      player.regenDelay = Math.max(0, (player.regenDelay || 0) - dt);
      if (player.regenDelay <= 0) {
        player.stamina = Math.min(1, player.stamina + dt * (player.exhausted ? 0.11 : 0.15));
      }
    }
    if (player.exhausted || player.stamina < 0.3) {
      breathAcc += dt;
      const period = player.exhausted ? 0.55 : (player.stamina < 0.12 ? 0.7 : 1.1);
      if (breathAcc > period) {
        breathAcc = 0;
        playNoise(0.28, 620, player.exhausted ? 0.09 : player.stamina < 0.12 ? 0.07 : 0.045, 'bandpass');
      }
    } else breathAcc = 0;

    const eye = player.crouch ? EYE_CROUCH : EYE_H;
    if (player.hidden && player.hideW) {
      const w = player.hideW;
      camera.position.set(
        w.x + Math.sin(w.rotY) * 0.08 + Math.sin(t * 1.4) * 0.006,
        1.5 + Math.sin(t * 2.2) * 0.01,
        w.z + Math.cos(w.rotY) * 0.08);
    } else {
      camera.position.set(player.x, eye + Math.sin(bobT * 2) * 0.035, player.z);
    }
    camera.rotation.order = 'YXZ';
    camera.rotation.y = player.yaw;
    camera.rotation.x = player.pitch;
    camShake = Math.max(0, camShake - dt * 5);
    // balancement du corps : penchement en strafe + respiration à l'arrêt
    const leanTarget = -(isTouch ? (Math.abs(input.strafe) > 0.15 ? input.strafe : 0)
      : (keys['KeyD'] ? 1 : keys['KeyA'] ? -1 : 0)) * 0.016;
    leanCur += (leanTarget - leanCur) * Math.min(1, dt * 6);
    camera.rotation.z = Math.sin(bobT) * 0.008 + leanCur
      + Math.sin(t * 1.5) * 0.003 + (Math.random() - 0.5) * camShake * 0.022;
    camera.position.y += (Math.random() - 0.5) * camShake * 0.02;

    player.battery = Math.max(0, player.battery - dt * (isHard() ? 0.013 : 0.008));
    if (player.battery <= 0 && !player.battWarned) {
      player.battWarned = true;
      playNoise(0.35, 1100, 0.1, 'highpass');
      toast('Lampe à plat... Trouve une pile.', 3500);
    }
    if (player.battery > 0 && player.battery < 0.16) {
      battBeepAcc += dt;
      if (battBeepAcc > 4) { battBeepAcc = 0; playNoise(0.07, 2600, 0.05, 'highpass'); }
    }
    const dying = player.battery > 0 && player.battery < 0.16 && Math.sin(t * 30) > 0.6;
    flashlight.intensity = player.battery > 0 ? 26 * (0.55 + player.battery * 0.45) * (dying ? 0.25 : 1) : 0;
    // réalisme : la lampe tremmote quand quelque chose de vivant est proche, le grain s'intensifie
    let nearDist = Infinity;
    for (const m of monsters) {
      if (!m.alive) continue;
      const dm = Math.hypot(m.x - player.x, m.z - player.z);
      if (dm < nearDist) nearDist = dm;
    }
    if (nearDist < 9) {
      flashlight.intensity *= Math.max(0.3, Math.min(1, 0.55 + nearDist / 20 + Math.sin(t * 47) * 0.14));
    }
    { const gEl = document.getElementById('grain');
      if (gEl) gEl.style.opacity = (0.10 + Math.max(0, (1 - Math.min(nearDist, 12) / 12)) * 0.16).toFixed(3); }
    camera.getWorldDirection(_v3);
    _v3.multiplyScalar(8).add(camera.position);
    flashTarget.position.lerp(_v3, Math.min(1, dt * 10));

    updateGun(dt);
    updateShotgun(dt);

    // ramassables
    for (const it of items) {
      if (it.taken) continue;
      const d = Math.hypot(it.mesh.position.x - player.x, it.mesh.position.z - player.z);
      if (d < 1.0) {
        it.taken = true;
        if (it.glint) levelGroup.remove(it.glint);
        levelGroup.remove(it.mesh);
        if (it.kind === 'fuse') {
          player.fuses++;
          pickupSound(true);
          whisper();
          toast(FUSE_BEATS[player.fuses - 1], 6000);
          if (player.fuses >= FUSES_NEEDED) $('objective').textContent = 'La porte de sortie est ouverte — FUIS.';
          if (player.fuses === 1 && !isHard() && !monsters.some(m => m.type === 'watcher')) spawnWatcher(14);
        } else if (it.kind === 'battery') {
          player.battery = Math.min(1, player.battery + 0.4);
          player.battWarned = false;
          pickupSound(false);
          toast('Pile récupérée (+40%)');
        } else if (it.kind === 'key') {
          if (!player.keyIds) player.keyIds = {};
          player.keyIds[it.data] = true;
          pickupSound(true);
          whisper();
          toast('Clé ' + it.label + ' récupérée — trouve la porte ' + it.label + '.', 4200);
          if (it.light) { levelGroup.remove(it.light); it.light = null; }
        } else if (it.kind === 'ammo') {
          gunRig.reserve += 7;
          pickupSound(false);
          toast('Boîte de munitions (+7)');
        } else {
          notesFound.push(it.data);
          if (!save.notes.includes(it.data)) { save.notes.push(it.data); persist(); }
          pickupSound(false);
          whisper();
          openNote(it.data);
        }
      }
    }

    // monstres
    let minDist = Infinity;
    for (const m of monsters) {
      const d = updateMonsterAI(m, dt);
      if (d < minDist) minDist = d;
    }
    if (minDist < 14) {
      heartbeatAcc += dt;
      const interval = 0.35 + (minDist / 14) * 0.85;
      if (heartbeatAcc > interval) {
        heartbeatAcc = 0;
        heartbeat(Math.max(0.05, 0.35 - minDist * 0.02));
      }
    }

    creakTimer -= dt;
    if (creakTimer <= 0) { creak(); creakTimer = 6 + Math.random() * 14; }

    ambientTimer -= dt;
    if (ambientTimer <= 0) {
      ambientTimer = 12 + Math.random() * 22;
      const r = Math.random();
      if (r < 0.22) playNoise(0.6, 150, 0.14);
      else if (r < 0.42) distantScream();
      else if (r < 0.62) playNoise(0.8, 2400, 0.05, 'highpass');
      else if (r < 0.8) { playNoise(0.4, 700, 0.08); setTimeout(() => playNoise(0.35, 600, 0.05), 260); }
      else creak();
    }

    // sortie / vannes
    const dExit = Math.hypot(cellCenterX(exitCell.c) - player.x, cellCenterZ(exitCell.r) - player.z);
    if (levelIdx === 0) {
      if (exitSign) exitSign.material.emissive.set(player.fuses >= FUSES_NEEDED ? 0x35c04c : 0xa41f1f);
      if (dExit < 2.2 && msgCooldown <= 0) {
        if (player.fuses >= FUSES_NEEDED) {
          if (exitDoor.position.z > cellCenterZ(exitCell.r) + CELL * 0.1) {
            if (!exitDoorMoving) { exitDoorMoving = true; doorGrind(); }
            exitDoor.position.z -= dt * 1.2;
          }
          else if (dExit < 1.2) winLevel();
        } else {
          toast(`Porte verrouillée — ${FUSES_NEEDED - player.fuses} fusible(s) manquant(s)`);
          msgCooldown = 3;
        }
      }
    } else {
      const done = player.valvesOpened >= VALVES_NEEDED;
      if (dExit < 1.4) {
        if (done) winLevel();
        else if (msgCooldown <= 0) { toast('La bonde est condamnée tant que les cuves ne sont pas vides.'); msgCooldown = 3; }
      }
    }

    // éclat des objets à ramasser + pulsation des fusibles blancs
    for (const it of items) {
      if (it.taken) continue;
      if (it.kind === 'fuse') {
        const pulse = 0.45 + Math.sin(t * 3.2 + (it.data || 0) * 1.7) * 0.28;
        const body = it.mesh.children[0];
        if (body && body.material && body.material.emissive) body.material.emissiveIntensity = pulse;
        if (it.light) it.light.intensity = 0.6 + pulse;
      }
      if (!it.glint) continue;
      if (it.ph === undefined) it.ph = Math.random() * Math.PI * 2;
      it.glint.material.opacity = 0.55 + Math.sin(t * 2.4 + it.ph) * 0.3;
    }

    // indice d'interaction
    let showUse = false;
    const bTarget = player.hidden ? null : nearestBarricade();
    if (player.hidden) { $('interact-hint').textContent = '[ E ] — SORTIR DE L\'ARMOIRE'; showUse = true; }
    else if (nearestWardrobe()) { $('interact-hint').textContent = '[ E ] — SE CACHER'; showUse = true; }
    else if (nearestCrate()) { $('interact-hint').textContent = shotgunRig.owned ? '[ E ] — PRENDRE LES CARTOUCHES' : '[ E ] — OUVRIR LA CAISSE'; showUse = true; }
    else if (nearestDoor()) { const dd = nearestDoor(); $('interact-hint').textContent = (player.keyIds || {})[dd.id] ? '[ E ] — DÉVERROUILLER LA PORTE' : 'PORTE VERROUILLÉE — TROUVE LA CLÉ'; showUse = true; }
    else if (bTarget) {
      const held = !!keys['KeyE'] || !!input.useHeld;
      if (held) {
        bTarget.pull = Math.min(1, bTarget.pull + dt / 1.5);
        pullAcc += dt;
        if (pullAcc > 0.4) {
          pullAcc = 0;
          playNoise(0.12, 230, 0.1);
          emitNoise(player.x, player.z, 5);
        }
        bTarget.group.rotation.z = Math.sin(t * 34) * 0.018 * (0.4 + bTarget.pull);
        if (bTarget.pull >= 1) {
          bTarget.removed = true;
          bTarget.group.visible = false;
          bTarget.group.rotation.z = 0;
          if (!playSample('door', { vol: 0.7, rate: 1.7, offset: 0.2, duration: 2.2 })) playNoise(0.4, 170, 0.24);
          playNoise(0.3, 90, 0.2);
          camShake = Math.max(camShake, 0.55);
          toast('Les planches cèdent... le passage est libre.');
        }
      } else {
        bTarget.pull = Math.max(0, bTarget.pull - dt * 0.8);
        bTarget.group.rotation.z = 0;
      }
      const pct = Math.round(Math.min(1, bTarget.pull) * 100);
      $('interact-hint').textContent = pct > 0
        ? `[ MAINTENIR E ] — ARRACHER LES PLANCHES ${pct}%`
        : '[ MAINTENIR E ] — ARRACHER LES PLANCHES';
      showUse = true;
    }
    else {
      const nv = levelIdx === 1 ? nearestValve() : null;
      if (nv) { $('interact-hint').textContent = '[ E ] — OUVRIR LA VANNE'; showUse = true; }
    }
    $('interact-hint').style.opacity = showUse ? 1 : 0;
    if (showUse) $('btn-use').classList.add('available'); else $('btn-use').classList.remove('available');
    msgCooldown -= dt;

    updateHUD();
    updateSonar(dt, t);

    const pZone = zoneOf(Math.floor(player.x / CELL), Math.floor(player.z / CELL));
    if (pZone !== lastZone && pZone >= 0 && pZone < 4) {
      lastZone = pZone;
      toast('— ' + ZONE_NAMES[pZone] + ' —', 2200);
    }
    // v15 : minimap retirée — remplacée par le détecteur sonar
  }

  // douilles éjectées + fumée
  for (const s of shells) {
    if (s.life <= 0) continue;
    s.life -= dt;
    if (s.life <= 0) { s.mesh.visible = false; continue; }
    s.vy -= 9.8 * dt;
    s.mesh.position.x += s.vx * dt;
    s.mesh.position.y += s.vy * dt;
    s.mesh.position.z += s.vz * dt;
    if (s.mesh.position.y < 0.02 && s.vy < 0) {
      s.mesh.position.y = 0.02; s.vy *= -0.35; s.vx *= 0.6; s.vz *= 0.6;
    }
    s.mesh.rotation.x += s.rx * dt;
    s.mesh.rotation.z += s.rz * dt;
  }
  for (const sm of smokes) {
    if (sm.life <= 0) continue;
    sm.life -= dt;
    if (sm.life <= 0) { sm.sp.visible = false; continue; }
    sm.sp.position.y += sm.vy * dt;
    const sc = sm.sp.scale.x + dt * 0.5;
    sm.sp.scale.set(sc, sc, 1);
    sm.sp.material.opacity = 0.5 * (sm.life / 0.7);
  }

  // anim des vannes (même en pause courte)
  for (const v of valves) {
    if (v.opened && v.anim > 0) {
      v.anim = Math.max(0, v.anim - dt * 1.2);
      v.wheel.rotation.x += dt * 7;
    }
  }

  // jumpscare
  if (scareTimer > 0) {
    scareTimer -= dt;
    const km = killer || monsters[0];
    if (km) {
      const h = km.type === 'crawler' ? 0.8 : 1.5;
      km.model.group.position.set(
        player.x - Math.sin(player.yaw) * 0.9, 0,
        player.z - Math.cos(player.yaw) * 0.9
      );
      km.model.group.rotation.y = player.yaw + (km.model.gltf ? 0 : Math.PI);
      if (km.type === 'vestige' && km.model.head) {
        km.model.head.position.y = h - 0.15;
        km.model.jaw.position.y = h - 0.38;
        km.model.jaw.rotation.x = Math.PI - 0.9;
        km.model.armL.rotation.x = -1.4; km.model.armR.rotation.x = -1.4;
      }
      camera.position.x += (Math.random() - 0.5) * 0.05;
      camera.position.y += (Math.random() - 0.5) * 0.05;
      camera.lookAt(km.model.group.position.x, h, km.model.group.position.z);
    }
    if (scareTimer <= 0) afterDeath();
  }

  renderer.render(scene, camera);
}

// ---------- Amorçage ----------
if (notesFound.length !== save.notes.length) { save.notes = notesFound.slice(); persist(); }
updateMenuButtons();
updateHUD();
animate();
window.__BOOT_OK__ = true;
const __be = document.getElementById('boot-error');
if (__be) __be.classList.add('hidden');
preloadModels();
window.__GAME = { monsters: () => monsters, gunGroup: () => gunGroup, gltfCache: () => gltfCache, player: () => player, camera: () => camera, scene: () => scene, spawn: (t) => spawnMonster(t, 2), wardrobes: () => wardrobes, barricades: () => barricades, crawl: () => crawlCells, crate: () => shotgunCrate, items: () => items, valves: () => valves, props: () => realPropsGroup, doors: () => lockedDoors, roomCells: () => lockedRoomCells, unlock: (i) => { const d = lockedDoors[i]; if (d) { if (!player.keyIds) player.keyIds = {}; player.keyIds[d.id] = true; interactDoor(d); } }, giveKey: (i) => { const d = lockedDoors[i]; if (d) { if (!player.keyIds) player.keyIds = {}; player.keyIds[d.id] = true; } }, solid: (c, r) => isSolidCell(c, r), iscrawl: (c, r) => isCrawlCell(c, r), cc: (c) => cellCenterX(c), cr: (r) => cellCenterZ(r), cellOf: (x, z) => [worldToCellX(x), worldToCellZ(z)], snd: () => SND, hide: () => nearestWardrobe() && hidePlayer(nearestWardrobe()), unhide: () => unhidePlayer(), fire: () => shoot(), tele: (x, z) => { player.x = x; player.z = z; }, shotgunOwned: () => shotgunRig.owned, shotgunAmmo: () => ({ mag: shotgunRig.mag, reserve: shotgunRig.reserve, reloading: shotgunRig.reloading, weapon: activeWeapon }), swap: () => switchWeapon(), bfs: (fc, fr, tc, tr, allow) => { const p = bfsPath(fc, fr, tc, tr, !!allow); return p ? p.length : null; }, dust: () => dust, hangLamps: () => hangLamps, keys: () => player.keyIds || {}, safe: (c, r) => isSafeCell(c, r), los: (x1, z1, x2, z2) => lineOfSight(x1, z1, x2, z2), safeCells: () => safeZoneCells, effroi: () => monsters.find(m => m.type === 'effroi'), seenNow: (i) => { const m = monsters[i]; return m ? playerSees(m) : null; }, cine: () => (typeof cine !== 'undefined' ? cine : null), skipCine: () => { if (typeof endCinematic === 'function') endCinematic(); }, sonar: () => sonarGroup };
