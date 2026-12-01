import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

import { SFX } from './audio.js';
import { FX } from './fx.js';
import { createWorld, makeGear } from './world.js';
import { Player } from './player.js';
import { Weapon } from './weapon.js';
import { Robot } from './robot.js';
import { DroneManager } from './enemies.js';
import { HUD } from './hud.js';
import { createComposer } from './postfx.js';
import { CinematicRunner, buildMidCinematic, buildVictory } from './cinematic.js';
import { Ship, createPieces, createBonuses, SHIP_POS } from './mission.js';
import { ASSET } from './assets.js';

const dom = document.getElementById('app');

const IS_TOUCH = (window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0) && !window.matchMedia('(pointer: fine)').matches;

const renderer = new THREE.WebGLRenderer({ antialias: !IS_TOUCH, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, IS_TOUCH ? 1.25 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = !IS_TOUCH;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
dom.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x2a1a10, 0.013);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 400);
scene.add(camera);
camera.position.set(-6, 22, 8);
camera.lookAt(8, 20, 0);

const loadingMenu = document.getElementById('loadingMenu');
const startMenu = document.getElementById('startMenu');
const pauseMenu = document.getElementById('pauseMenu');
const gameoverMenu = document.getElementById('gameoverMenu');
const loadingFill = document.getElementById('loadingFill');
const loadingTip = document.getElementById('loadingTip');

const tips = [
  'Préchauffage des pistons…',
  'Inspection du ballon par des Lutins non rémunérés…',
  'Vérification du panier (la lessive est sèche)…',
  'Calibrage de l\'humour de Cliquot (trop haut, on baisse)…',
  'Chargement de la poudre de perlimpinpin industrielle…',
];
let tipIdx = 0;
const tipTimer = setInterval(() => { loadingTip.textContent = tips[++tipIdx % tips.length]; }, 1600);

const manager = new THREE.LoadingManager();
manager.onProgress = (url, loaded, total) => {
  loadingFill.style.width = Math.round((loaded / total) * 100) + '%';
};
manager.onLoad = () => {
  clearInterval(tipTimer);
  loadingTip.textContent = 'Prêt. La vapeur monte.';
  setTimeout(() => {
    loadingMenu.classList.add('hidden');
    startMenu.classList.remove('hidden');
  }, 500);
};
manager.onError = (url) => {
  clearInterval(tipTimer);
  loadingTip.style.color = '#ff8f6a';
  loadingTip.textContent = `Échec de chargement : ${url}. Si vous avez ouvert le fichier en double-clic, utilisez brassfall-standalone.html, ou servez le dossier (python3 -m http.server).`;
};

const sfx = new SFX();
const hud = new HUD();
const fx = new FX(scene);
const player = new Player(camera, renderer.domElement, sfx);
const weapon = new Weapon(camera, sfx, fx);
const robot = new Robot(scene, sfx, fx, (n, t, d) => hud.subtitle(n, t, d));
const droneRustMat = new THREE.MeshStandardMaterial({ color: 0xa06a45, roughness: 0.82, metalness: 0.55 });
const droneBrassMat = new THREE.MeshStandardMaterial({ color: 0xc9992e, roughness: 0.32, metalness: 0.95 });
const drones = new DroneManager(scene, player, sfx, fx, droneRustMat, droneBrassMat);
const cine = new CinematicRunner({ camera, hud, dom: renderer.domElement });

new RGBELoader(manager).load(ASSET('assets/sky_2k.hdr'), (tex) => {
  tex.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = tex;
  scene.backgroundIntensity = 0.85;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(tex).texture;
  scene.environmentIntensity = 0.5;
  pmrem.dispose();
});

const textureLoader = new THREE.TextureLoader(manager);
const gltfLoader = new GLTFLoader(manager);
const world = createWorld(scene, textureLoader, renderer.capabilities.getMaxAnisotropy(), gltfLoader);

const sun = new THREE.DirectionalLight(0xffb070, 2.6);
sun.position.set(45, 32, -28);
sun.castShadow = true;
sun.shadow.mapSize.set(IS_TOUCH ? 1024 : 2048, IS_TOUCH ? 1024 : 2048);
sun.shadow.camera.left = -55;
sun.shadow.camera.right = 55;
sun.shadow.camera.top = 55;
sun.shadow.camera.bottom = -55;
sun.shadow.camera.far = 160;
sun.shadow.bias = -0.0006;
scene.add(sun);
scene.add(new THREE.HemisphereLight(0x5a4630, 0x1a120c, 0.5));

const postfx = createComposer(renderer, scene, camera, !IS_TOUCH);
weapon.load(manager);
robot.load(manager, () => {
  robot.group.position.set(SHIP_POS.x - 4, 0, SHIP_POS.z + 5);
  robot.group.rotation.y = -0.6;
  robot.group.visible = false;
});

const ship = new Ship(scene, sfx, fx);
ship.load(manager);
world.colliders.push(ship.collider);

const gearProto = makeGear(8, 0.5, 0.12, new THREE.MeshStandardMaterial({ color: 0xb98a2e, roughness: 0.4, metalness: 0.9 }));
const pieces = createPieces(scene, null, sfx, fx, manager);
const bonuses = createBonuses(scene, sfx, fx);

const state = {
  mode: 'loading',
  mission: 'trapped',
  score: 0,
  kills: 0,
  wave: 0,
  shotsFired: 0,
  shotsHit: 0,
  waveBreak: 0,
  upgraded: false,
  jokeCooldown: 0,
  piecesGot: 0,
  repairProgress: 0,
};

const raycaster = new THREE.Raycaster();
raycaster.far = 80;

function shoot() {
  state.shotsFired++;
  raycaster.set(player.aimOrigin(), player.aimDir(weapon.spread));
  const targets = [world.group, scene];
  const hits = raycaster.intersectObjects(targets, true).filter((h) => h.object.isMesh && !h.object.userData.droneProjectile);
  for (const h of hits) {
    let o = h.object;
    let drone = null;
    while (o) {
      if (o.userData && o.userData.drone && !o.userData.drone.dead) { drone = o.userData.drone; break; }
      o = o.parent;
    }
    if (drone) {
      state.shotsHit++;
      const destroyed = drone.takeHit(1, h.point);
      hud.showHitmarker();
      sfx.hit();
      if (destroyed) {
        drones.explodeDrone(drone, gearProto);
        state.score += 100;
        state.kills++;
        if (drones.onKill) drones.onKill();
      }
    } else {
      fx.burstSparks(h.point, 7, 2.6);
      fx.puffSmoke(h.point, 1);
    }
    break;
  }
  hud.expandCrosshair();
}

drones.onPlayerHit = (dmg) => {
  if (state.mode !== 'playing') return;
  const dead = player.damage(dmg);
  hud.setHp(player.hp, player.maxHp);
  hud.flashDamage();
  sfx.hurt();
  if (dead) gameOver();
};

drones.onKill = () => {
  refreshStats();
};

function nearestThreat() {
  let best = null;
  let bestD = Infinity;
  for (const d of drones.drones) {
    if (d.dead) continue;
    const dist = d.group.position.distanceTo(player.pos);
    if (dist < bestD) { bestD = dist; best = d; }
  }
  return best ? best.group.position : null;
}

function refreshStats() {
  hud.setStats(state.score, `${bonuses.got()}/${bonuses.total()}`, state.kills);
}

function objectiveText() {
  if (state.mission === 'collect') return `Pièces : <b>${state.piecesGot}/3</b> · Boustrophéons : <b>${bonuses.got()}/${bonuses.total()}</b> — suivez les faisceaux`;
  if (state.mission === 'repair') return `RÉPAREZ L'AÉROSTAT · Boustrophéons : <b>${bonuses.got()}/${bonuses.total()}</b>`;
  return null;
}

function playMidCinematic() {
  state.mode = 'cinematic';
  player.enabled = false;
  document.exitPointerLock();
  weapon.root.visible = false;

  const steps = buildMidCinematic(robot, player);

  cine.play(steps, () => {
    player.maxHp = 125;
    player.hp = 125;
    weapon.magSize = 8;
    hud.setHp(player.hp, player.maxHp);
    hud.setAmmo(weapon.ammo, weapon.magSize, weapon.state === 'reloading');
    hud.flashHeal();
    sfx.upgrade();
    resumeGameplay();
  });
}

function lockPointer() {
  if (IS_TOUCH) return;
  const p = renderer.domElement.requestPointerLock();
  if (p && p.catch) p.catch(() => {});
}

function enterFullscreen() {
  try {
    const el = document.documentElement;
    if (document.fullscreenElement === el) return;
    const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : null;
    if (p && p.catch) p.catch(() => {});
    if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
  } catch (e) {}
}

function resumeGameplay() {
  enterFullscreen();
  state.mode = 'playing';
  weapon.root.visible = true;
  hud.show();
  player.enabled = true;
  lockPointer();
}

function freePlayer() {
  state.mode = 'playing';
  state.mission = 'collect';
  player.canMove = true;
  weapon.root.visible = true;
  hud.show();
  hud.setHp(player.hp, player.maxHp);
  hud.setAmmo(weapon.ammo, weapon.magSize, false);
  hud.setStats(0, 1, 0);
  hud.setObjective('Retrouvez les <b>3 pièces</b> de l\u2019aérostat — suivez les faisceaux');
  lockPointer();
  fx.puffSmoke(player.pos.clone().add(new THREE.Vector3(0, -1.2, 0)), 1.4);
  fx.puffSteam(player.pos.clone().add(new THREE.Vector3(0, -1, 0)), 1);
  sfx.clank(0.9);
  pieces.reveal();
  refreshStats();
  robot.show(new THREE.Vector3(player.pos.x + 2.2, 0, player.pos.z + 1.2));
  robot.followMode();
  robot.doEmote('hop');
  robot.speak("Et de trois ! Le capitaine est opérationnel. Enfin… debout. Les 3 pièces de l'aérostat sont marquées par des faisceaux. Et si vous croisez des boustrophéons par là, ma patte de rechange dit merci.", 5.5);
}

function startRepair() {
  state.mission = 'repair';
  hud.setObjective('Réparez l\u2019aérostat : <b>maintenez E</b> près de l\u2019épave');
  robot.speak("Trois sur trois ! Direction l'épave. Maintenez E contre la coque et priez la Reine pour que ça tienne.", 4.5);
}

function completeRepair() {
  state.mission = 'done';
  state.mode = 'cinematic';
  player.enabled = false;
  player.canMove = false;
  document.exitPointerLock();
  weapon.root.visible = false;
  hud.hint(null);
  hud.setObjective(null);
  sfx.upgrade();
  robot.show(new THREE.Vector3(SHIP_POS.x + 3.5, 0, SHIP_POS.z + 3));
  robot.followMode();

  cine.play(buildVictory({ robot, ship, camera, player }), () => {
    state.mission = 'done';
    state.mode = 'gameover';
    player.enabled = false;
    hud.hide();
    document.querySelector('#gameoverMenu h1').textContent = 'LA VAPEUR VOUS SALUE';
    document.getElementById('gameoverStats').innerHTML =
      `<b>${state.score}</b> boustrophéons · <b>${bonuses.got()}/${bonuses.total()}</b> trouvailles · <b>${state.piecesGot}/3</b> pièces · mission accomplie`;
    document.getElementById('gameoverQuote').textContent = '« Un décollage sans incident majeur. Je suis ému. Presque. » — Cliquot';
    document.getElementById('retryBtn').textContent = 'Rejouer';
    gameoverMenu.classList.remove('hidden');
    sfx.upgrade();
  });
}

function gameOver() {
  state.mode = 'gameover';
  player.enabled = false;
  document.exitPointerLock();
  hud.hide();
  const acc = state.shotsFired > 0 ? Math.round((state.shotsHit / state.shotsFired) * 100) : 0;
  document.getElementById('gameoverStats').innerHTML =
    `<b>${state.score}</b> boustrophéons · <b>${state.wave}</b> salves · <b>${state.kills}</b> automates démontés · <b>${acc} %</b> de précision`;
  const quotes = [
    "« Techniquement, il a bien résisté. Deux secondes de plus que le précédent. » — Cliquot",
    "« Le rapport de fin de service mentionnera votre courage, et aussi le bruit. » — Cliquot",
    "« J'ai tout vu. Je ne rien dirai à la Reine. Probablement. » — Cliquot",
  ];
  document.getElementById('gameoverQuote').textContent = quotes[Math.floor(Math.random() * quotes.length)];
  gameoverMenu.classList.remove('hidden');
  sfx.explosion();
}

function startGame() {
  enterFullscreen();
  sfx.ensure();
  sfx.loadSamples(Object.fromEntries(
    ['steam', 'shot', 'clank', 'step', 'boom', 'wind', 'gear', 'reload', 'pickup'].map((k) => [k, ASSET(`assets/snd_${k}.mp3`)])
  ));
  startMenu.classList.add('hidden');
  state.mode = 'trapped';
  state.mission = 'trapped';
  ship.group.visible = true;
  ship.impact();
  player.pos.set(SHIP_POS.x - 3.2, 1.7, SHIP_POS.z + 4.2);
  player.yaw = 0.55;
  player.pitch = 0.05;
  player.vel.set(0, 0, 0);
  player.enabled = true;
  player.canMove = false;
  robot.group.visible = false;
  weapon.root.visible = false;
  lockPointer();
}

document.getElementById('startBtn').addEventListener('click', startGame);
document.getElementById('resumeBtn').addEventListener('click', () => {
  pauseMenu.classList.add('hidden');
  resumeGameplay();
});
document.getElementById('retryBtn').addEventListener('click', () => location.reload());

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer.domElement;
  if (!IS_TOUCH && !locked && state.mode === 'playing') {
    state.mode = 'paused';
    player.enabled = false;
    pauseMenu.classList.remove('hidden');
  }
});

let mouseDown = false;
document.addEventListener('mousedown', (e) => {
  if (state.mode !== 'playing' || document.pointerLockElement !== renderer.domElement) return;
  if (e.button === 0) {
    mouseDown = true;
    if (weapon.fire(clock.elapsedTime)) shoot();
  } else if (e.button === 2) {
    weapon.wantAds = true;
  }
});
document.addEventListener('mouseup', (e) => {
  if (e.button === 0) mouseDown = false;
  if (e.button === 2) weapon.wantAds = false;
});
document.addEventListener('contextmenu', (e) => e.preventDefault());

document.addEventListener('mousedown', () => {
  if (!IS_TOUCH && (state.mode === 'playing' || state.mode === 'trapped') && document.pointerLockElement !== renderer.domElement) {
    lockPointer();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') {
    const muted = sfx.toggleMute();
    hud.subtitle('SON', muted ? 'Silence de cathédrale.' : 'La vapeur revient.', 1.6);
  }
  if (state.mode === 'trapped' && e.code === 'KeyE') {
    freePlayer();
    return;
  }
  if (state.mode !== 'playing') return;
  if (e.code === 'KeyR') {
    if (weapon.startReload()) hud.setAmmo(weapon.ammo, weapon.magSize, true);
  }
  if (e.code === 'KeyF') tryBuddy();
});

function tryBuddy() {
  if (state.mode !== 'playing') return;
  const dist = robot.group.position.distanceTo(player.pos);
  if (dist < 4.5 && state.jokeCooldown <= 0 && robot.ready) {
    state.jokeCooldown = 10;
    robot.joke();
    if (player.hp < player.maxHp) {
      player.heal(15);
      hud.setHp(player.hp, player.maxHp);
      hud.flashHeal();
      hud.subtitle('CLIQUOT — unité d\'assistance', 'Petite ressoudures gratuites. Ça vous fera ça de moins sur l\'addition.', 3);
    }
  }
}

if (IS_TOUCH) {
  const touchUI = document.getElementById('touchUI');
  touchUI.classList.add('on');
  const ctrl = document.querySelector('#startMenu .controls');
  if (ctrl) ctrl.innerHTML = '<div><b>Stick gauche</b> se déplacer</div><div><b>Glisser à droite</b> viser</div><div><b>TIR / SAUT / E / R / VISER</b> actions</div><div><b>F</b> parler à Cliquot</div>';

  const stick = document.getElementById('stickZone');
  const knob = document.getElementById('stickKnob');
  let stickId = null;
  const setStick = (t) => {
    const r = stick.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = t.clientX - cx, dy = t.clientY - cy;
    const max = r.width / 2 - 12;
    const d = Math.hypot(dx, dy);
    if (d > max) { dx *= max / d; dy *= max / d; }
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    player.touch.mx = dx / max;
    player.touch.mz = dy / max;
  };
  const resetStick = () => {
    stickId = null;
    knob.style.transform = 'translate(-50%, -50%)';
    player.touch.mx = 0;
    player.touch.mz = 0;
  };
  stick.addEventListener('touchstart', (e) => { e.preventDefault(); const t = e.changedTouches[0]; stickId = t.identifier; setStick(t); }, { passive: false });
  stick.addEventListener('touchmove', (e) => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === stickId) setStick(t); }, { passive: false });
  stick.addEventListener('touchend', (e) => { for (const t of e.changedTouches) if (t.identifier === stickId) resetStick(); });
  stick.addEventListener('touchcancel', resetStick);

  const lookZone = document.getElementById('lookZone');
  let lookId = null, lookX = 0, lookY = 0;
  lookZone.addEventListener('touchstart', (e) => { e.preventDefault(); const t = e.changedTouches[0]; lookId = t.identifier; lookX = t.clientX; lookY = t.clientY; }, { passive: false });
  lookZone.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier !== lookId) continue;
      player.look((t.clientX - lookX) * 1.7, (t.clientY - lookY) * 1.7);
      lookX = t.clientX; lookY = t.clientY;
    }
  }, { passive: false });
  lookZone.addEventListener('touchend', (e) => { for (const t of e.changedTouches) if (t.identifier === lookId) lookId = null; });
  lookZone.addEventListener('touchcancel', () => { lookId = null; });

  const hold = (id, down, up) => {
    const el = document.getElementById(id);
    el.addEventListener('touchstart', (e) => { e.preventDefault(); el.classList.add('held'); down(); }, { passive: false });
    const end = (e) => { e.preventDefault(); el.classList.remove('held'); if (up) up(); };
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
  };

  hold('btnFire', () => { mouseDown = true; }, () => { mouseDown = false; });
  hold('btnJump', () => { player.touch.jump = true; }, () => { player.touch.jump = false; });
  hold('btnAct', () => {
    if (state.mode === 'trapped') { freePlayer(); return; }
    player.keys.add('KeyE');
  }, () => { player.keys.delete('KeyE'); });
  hold('btnRel', () => {
    if (state.mode === 'playing' && weapon.startReload()) hud.setAmmo(weapon.ammo, weapon.magSize, true);
  });
  const btnAds = document.getElementById('btnAds');
  btnAds.addEventListener('touchstart', (e) => {
    e.preventDefault();
    weapon.wantAds = !weapon.wantAds;
    btnAds.classList.toggle('held', weapon.wantAds);
  }, { passive: false });
  hold('btnBot', () => tryBuddy());

  document.body.addEventListener('touchmove', (e) => { if (e.target.closest && !e.target.closest('.menu')) e.preventDefault(); }, { passive: false });
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  postfx.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
let tickTimer = 6;
let repairBar = '';

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const t = clock.elapsedTime;

  world.update(dt, t);
  ship.update(dt, t);
  pieces.update(dt, t);
  fx.update(dt);
  postfx.update(t);

  tickTimer -= dt;
  if (tickTimer <= 0) {
    tickTimer = 5 + Math.random() * 7;
    if (sfx.ctx && state.mode !== 'loading') sfx.gearTick();
  }

  if (cine.active) {
    cine.update(dt);
    if (robot.ready && robot.mode !== 'hidden') robot.update(dt, t, camera.position);
  } else if (state.mode === 'playing' || state.mode === 'trapped' || state.mode === 'paused') {
    if (state.mode === 'playing' || state.mode === 'trapped') {
      const mdx = player.mouse.dx;
      const mdy = player.mouse.dy;
      player.update(dt, world.colliders);

      if (state.mode === 'trapped') {
        hud.hint('<b>E</b> — vous dégager des décombres');
      } else {
        weapon.update(dt, t, player.speed2D, mdx, mdy);

        if (!IS_TOUCH && document.pointerLockElement !== renderer.domElement) {
          hud.hint('<b>Clic</b> — prendre le contrôle');
        } else {
          hud.hint(null);
        }
        if (mouseDown && weapon.canFire(t)) {
          if (weapon.fire(t)) shoot();
        }
        if (weapon.state === 'reloading') hud.setAmmo(weapon.ammo, weapon.magSize, true);
        else hud.setAmmo(weapon.ammo, weapon.magSize, false);

        const b = bonuses.nearest(player.pos, 2.4);
        if (b && (state.mission === 'collect' || state.mission === 'repair')) {
          bonuses.collect(b);
          state.score += 150;
          refreshStats();
          hud.setObjective(objectiveText());
          robot.speak(b.line, 3.2);
        }

        if (state.mission === 'collect') {
          const p = pieces.nearest(player.pos, 2.6);
          if (p) {
            pieces.collect(p);
            state.piecesGot++;
            state.score += 250;
            refreshStats();
            if (state.piecesGot < 3) {
              hud.setObjective(objectiveText());
              robot.speak(p.line, 3.8);
            } else {
              startRepair();
            }
          }
        } else if (state.mission === 'repair') {
          const dist = Math.hypot(player.pos.x - SHIP_POS.x, player.pos.z - SHIP_POS.z);
          if (dist < 7.5) {
            if (player.keys.has('KeyE')) {
              state.repairProgress = Math.min(1, state.repairProgress + dt / 4);
              const n = Math.round(state.repairProgress * 14);
              repairBar = '▮'.repeat(n) + '▯'.repeat(14 - n);
              hud.hint(`Réparation… ${repairBar}`);
              if (Math.random() < dt * 6) {
                fx.puffSteam(SHIP_POS.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 1, (Math.random() - 0.5) * 3)), 0.7);
                sfx.steamPuff();
              }
              if (state.repairProgress >= 1) completeRepair();
            } else {
              hud.hint('<b>Maintenez E</b> pour réparer l\u2019aérostat');
            }
          } else {
            hud.hint(null);
          }
        } else {
          if (robot.ready && robot.group.position.distanceTo(player.pos) < 4.5 && state.jokeCooldown <= 0) {
            hud.hint('<b>F</b> — demander un conseil à Cliquot');
          } else {
            hud.hint(null);
          }
        }

        if (state.jokeCooldown > 0) state.jokeCooldown -= dt;

        drones.update(dt, t);
        if (robot.ready) robot.update(dt, t, player.pos, nearestThreat());
      }
    }
  }

  postfx.composer.render();
}
animate();
