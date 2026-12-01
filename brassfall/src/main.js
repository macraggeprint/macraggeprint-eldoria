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
import { CinematicRunner, buildIntro, buildMidCinematic } from './cinematic.js';
import { ASSET } from './assets.js';

const dom = document.getElementById('app');

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
dom.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x2a1a10, 0.013);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 400);
scene.add(camera);
camera.position.set(0, 1.75, 14);
camera.lookAt(4, 1.2, 6);

const loadingMenu = document.getElementById('loadingMenu');
const startMenu = document.getElementById('startMenu');
const pauseMenu = document.getElementById('pauseMenu');
const gameoverMenu = document.getElementById('gameoverMenu');
const loadingFill = document.getElementById('loadingFill');
const loadingTip = document.getElementById('loadingTip');

const tips = [
  'Préchauffage des pistons…',
  'Polissage du laiton par des Lutins non rémunérés…',
  'Installation de la Reine dans son fauteuil volant…',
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
const drones = new DroneManager(scene, player, sfx, fx, null, null);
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
const world = createWorld(scene, textureLoader, renderer.capabilities.getMaxAnisotropy());

const sun = new THREE.DirectionalLight(0xffb070, 2.6);
sun.position.set(45, 32, -28);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -55;
sun.shadow.camera.right = 55;
sun.shadow.camera.top = 55;
sun.shadow.camera.bottom = -55;
sun.shadow.camera.far = 160;
sun.shadow.bias = -0.0006;
scene.add(sun);
scene.add(new THREE.HemisphereLight(0x5a4630, 0x1a120c, 0.5));

const postfx = createComposer(renderer, scene, camera);
weapon.load(manager);
robot.load(manager, () => {
  robot.group.position.set(4, 0, 6);
  robot.group.rotation.y = -0.6;
  robot.group.visible = false;
});

const pedestal = new THREE.Mesh(
  new THREE.CylinderGeometry(1.1, 1.4, 0.5, 18),
  new THREE.MeshStandardMaterial({ color: 0x6d5433, roughness: 0.8, metalness: 0.3 })
);
pedestal.position.set(4, 0.25, 6);
pedestal.castShadow = true;
pedestal.receiveShadow = true;
pedestal.visible = false;
scene.add(pedestal);
world.colliders.push({ x: 4, z: 6, r: 1.5 });

const gearProto = makeGear(8, 0.5, 0.12, new THREE.MeshStandardMaterial({ color: 0xb98a2e, roughness: 0.4, metalness: 0.9 }));

const state = {
  mode: 'loading',
  score: 0,
  kills: 0,
  wave: 0,
  shotsFired: 0,
  shotsHit: 0,
  waveBreak: 0,
  upgraded: false,
  jokeCooldown: 0,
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
  hud.setStats(state.score, Math.max(1, state.wave), state.kills);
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

function startWave() {
  state.wave++;
  hud.setStats(state.score, state.wave, state.kills);
  const count = 2 + state.wave;
  drones.spawnWave(count);
  robot.speak(`Salve ${state.wave} : ${count} automates entrants. Je décompte, c'est mon hobby.`, 3.5);
  sfx.clank(0.7);
}

function onWaveCleared() {
  if (state.wave === 2 && !state.upgraded) {
    state.upgraded = true;
    playMidCinematic();
    return;
  }
  state.waveBreak = 5;
  robot.speak("Place nettoyée ! Je note : « le capitaine a survécu ». C'est flatteur pour un mardi.", 3.6);
}

function playMidCinematic() {
  state.mode = 'cinematic';
  player.enabled = false;
  document.exitPointerLock();
  weapon.root.visible = false;

  const steps = buildMidCinematic(robot, player);
  const last = steps[steps.length - 1];
  last.cam = [player.pos.x, 1.75, player.pos.z];
  last.look = [robot.group.position.x, 1.1, robot.group.position.z];

  cine.play(steps, () => {
    player.maxHp = 125;
    player.hp = 125;
    weapon.magSize = 8;
    hud.setHp(player.hp, player.maxHp);
    hud.setAmmo(weapon.ammo, weapon.magSize, weapon.state === 'reloading');
    hud.flashHeal();
    sfx.upgrade();
    resumeGameplay();
    setTimeout(startWave, 2500);
  });
}

function resumeGameplay() {
  state.mode = 'playing';
  weapon.root.visible = true;
  hud.show();
  player.enabled = true;
  const p = renderer.domElement.requestPointerLock();
  if (p && p.catch) p.catch(() => {});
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
  sfx.ensure();
  startMenu.classList.add('hidden');
  state.mode = 'cinematic';
  pedestal.visible = true;
  robot.show(new THREE.Vector3(4, 0.5, 6));
  robot.doEmote('bow');

  const intro = buildIntro(robot, weapon, player);
  cine.play(intro, () => {
    pedestal.visible = false;
    robot.group.position.y = 0;
    robot.followMode();
    hud.show();
    hud.setHp(player.hp, player.maxHp);
    hud.setAmmo(weapon.ammo, weapon.magSize, false);
    hud.setStats(0, 1, 0);
    resumeGameplay();
    setTimeout(startWave, 1500);
  });
}

document.getElementById('startBtn').addEventListener('click', startGame);
document.getElementById('resumeBtn').addEventListener('click', () => {
  pauseMenu.classList.add('hidden');
  resumeGameplay();
});
document.getElementById('retryBtn').addEventListener('click', () => location.reload());

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer.domElement;
  if (!locked && state.mode === 'playing') {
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
  if (state.mode === 'playing' && document.pointerLockElement !== renderer.domElement) {
    const p = renderer.domElement.requestPointerLock();
    if (p && p.catch) p.catch(() => {});
  }
});

document.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') {
    const muted = sfx.toggleMute();
    hud.subtitle('SON', muted ? 'Silence de cathédrale.' : 'La vapeur revient.', 1.6);
  }
  if (state.mode !== 'playing') return;
  if (e.code === 'KeyR') {
    if (weapon.startReload()) hud.setAmmo(weapon.ammo, weapon.magSize, true);
  }
  if (e.code === 'KeyF') {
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
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  postfx.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
let tickTimer = 6;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const t = clock.elapsedTime;

  world.update(dt, t);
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
  } else if (state.mode === 'playing' || state.mode === 'paused') {
    if (state.mode === 'playing') {
      const mdx = player.mouse.dx;
      const mdy = player.mouse.dy;
      player.update(dt, world.colliders);
      weapon.update(dt, t, player.speed2D, mdx, mdy);

      if (document.pointerLockElement !== renderer.domElement) {
        hud.hint('<b>Clic</b> — prendre le contrôle');
      } else if (robot.ready && robot.group.position.distanceTo(player.pos) < 4.5 && state.jokeCooldown <= 0) {
        hud.hint('<b>F</b> — demander un conseil à Cliquot');
      } else {
        hud.hint(null);
      }
      if (mouseDown && weapon.canFire(t)) {
        if (weapon.fire(t)) shoot();
      }
      if (weapon.state === 'reloading') hud.setAmmo(weapon.ammo, weapon.magSize, true);
      else hud.setAmmo(weapon.ammo, weapon.magSize, false);

      if (state.jokeCooldown > 0) state.jokeCooldown -= dt;

      drones.update(dt, t);
      if (drones.aliveCount === 0 && state.waveBreak === 0 && state.wave > 0) {
        state.waveBreak = 1;
        onWaveCleared();
      }
      if (state.waveBreak > 0) {
        state.waveBreak -= dt;
        if (state.waveBreak <= 0) {
          state.waveBreak = 0;
          startWave();
        }
      }
      if (robot.ready) robot.update(dt, t, player.pos, nearestThreat());
    }
  }

  postfx.composer.render();
}
animate();
