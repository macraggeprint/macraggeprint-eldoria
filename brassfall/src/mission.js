import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ASSET } from './assets.js';
import { makeGear } from './world.js';

export const SHIP_POS = new THREE.Vector3(17, 0, -13);

export class Ship {
  constructor(scene, sfx, fx) {
    this.scene = scene;
    this.sfx = sfx;
    this.fx = fx;
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.state = 'hidden';
    this.stateT = 0;
    this.ready = false;
    this.smokeTimer = 0;
    this.wreckPos = SHIP_POS.clone();
    this.wreckQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.14, 0.5, 0.5));
    this.collider = { x: SHIP_POS.x, z: SHIP_POS.z, r: 4.6 };
    this.pathFrom = new THREE.Vector3(-34, 30, 44);
    this.pathTo = new THREE.Vector3(SHIP_POS.x, 25, SHIP_POS.z);
    this.ember = null;
    this._onUpdate = null;
  }

  buildFallback() {
    const g = new THREE.Group();
    const envelopeMat = new THREE.MeshStandardMaterial({ color: 0xc8b088, roughness: 0.7, metalness: 0.1 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9992e, roughness: 0.32, metalness: 0.95 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6d4a28, roughness: 0.85, metalness: 0.05 });
    const balloon = new THREE.Mesh(new THREE.SphereGeometry(3.1, 24, 18), envelopeMat);
    balloon.scale.set(1, 1.28, 1);
    balloon.castShadow = true;
    g.add(balloon);
    const band = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.09, 8, 30), brassMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.4;
    g.add(band);
    const cage = new THREE.Mesh(new THREE.SphereGeometry(1.05, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), brassMat);
    cage.position.y = -1.7;
    cage.rotation.x = Math.PI;
    g.add(cage);
    const gondola = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 1.3), woodMat);
    gondola.position.y = -4.1;
    gondola.castShadow = true;
    g.add(gondola);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 1.5), brassMat);
    rim.position.y = -3.55;
    g.add(rim);
    for (const sx of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.6, 4), envelopeMat);
      fin.position.set(0, 1.8, sx * 2.9);
      fin.rotation.x = sx * Math.PI / 2;
      fin.scale.y = 0.25;
      g.add(fin);
      for (const rx of [-0.9, 0.9]) {
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.5, 5), brassMat);
        rope.position.set(rx, -2.7, sx * 0.5);
        rope.rotation.z = rx * 0.35;
        g.add(rope);
      }
    }
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.4, 10), brassMat);
    stack.position.set(0, -3.2, 0);
    g.add(stack);
    g.scale.setScalar(0.98);
    return g;
  }

  load(manager, onReady) {
    const loader = new GLTFLoader(manager);
    const finish = (model) => {
      model.traverse((o) => {
        if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
      });
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z);
      const scale = 9.5 / maxDim;
      model.scale.setScalar(scale);
      model.position.set(0, -box.max.y * scale * 0.62, 0);
      this.group.add(model);
      this.ready = true;
      this.ember = new THREE.PointLight(0xff7830, 0, 26, 2);
      this.ember.position.set(0, 0.4, 0.6);
      this.group.add(this.ember);
      if (onReady) onReady();
    };
    loader.load(
      ASSET('assets/airship_opt.glb'),
      (gltf) => finish(gltf.scene),
      undefined,
      () => finish(this.buildFallback())
    );
  }

  flyIn() {
    this.group.visible = this.ready;
    this.state = 'flying';
    this.stateT = 0;
    this.group.position.copy(this.pathFrom);
    this.group.quaternion.identity();
  }

  beginFall() {
    if (this.state === 'wreck' || this.state === 'falling') return;
    this.state = 'falling';
    this.stateT = 0;
    this.fallFrom = this.group.position.clone();
  }

  impact() {
    this.state = 'wreck';
    this.stateT = 0;
    this.group.position.copy(this.wreckPos);
    this.group.quaternion.copy(this.wreckQuat);
    if (this.ember) this.ember.intensity = 18;
    this.sfx.explosion();
    this.fx.explosionFlash(this.wreckPos.clone().add(new THREE.Vector3(0, 1.5, 0)));
    for (let i = 0; i < 7; i++) {
      const p = this.wreckPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 7, 0.6 + Math.random() * 2, (Math.random() - 0.5) * 7));
      this.fx.puffSmoke(p, 1.6);
      this.fx.puffSteam(p, 1.2);
    }
    this.sfx.steamPuff();
  }

  rise() {
    this.state = 'rising';
    this.stateT = 0;
    this.riseFrom = this.group.position.clone();
  }

  update(dt, t) {
    this.stateT += dt;
    if (this.state === 'flying') {
      const k = Math.min(1, this.stateT / 8.5);
      this.group.position.lerpVectors(this.pathFrom, this.pathTo, k * k * (3 - 2 * k));
      this.group.position.y += Math.sin(t * 1.4) * 0.35;
      this.group.rotation.z = Math.sin(t * 0.9) * 0.05;
    } else if (this.state === 'falling') {
      const k = Math.min(1, this.stateT / 2.1);
      const e = k * k;
      this.group.position.lerpVectors(this.fallFrom, this.wreckPos, e);
      this.group.position.x += Math.sin(t * 9) * 0.3 * (1 - k);
      this.group.quaternion.slerp(this.wreckQuat, Math.min(1, 3.5 * dt));
      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0) {
        this.smokeTimer = 0.22;
        this.fx.puffSmoke(this.group.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 0.5, (Math.random() - 0.5) * 2)), 0.9);
      }
    } else if (this.state === 'wreck') {
      if (this.ember) this.ember.intensity = 12 + Math.sin(t * 7.3) * 4 + Math.sin(t * 13.7) * 2;
      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0) {
        this.smokeTimer = 0.85 + Math.random() * 0.5;
        const p = this.wreckPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3.4, 1.2 + Math.random(), (Math.random() - 0.5) * 3.4));
        this.fx.puffSmoke(p, 0.85);
        this.fx.puffSteam(p, 0.55);
      }
    } else if (this.state === 'rising') {
      const k = Math.min(1, this.stateT / 6);
      const e = k * k * (3 - 2 * k);
      this.group.quaternion.slerp(new THREE.Quaternion(), Math.min(1, 1.6 * dt));
      this.group.position.lerpVectors(this.wreckPos, new THREE.Vector3(SHIP_POS.x, 36, SHIP_POS.z - 6), e);
      if (this.ember) this.ember.intensity = Math.max(0, 12 * (1 - k));
      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0 && k < 0.85) {
        this.smokeTimer = 0.16;
        this.fx.puffSteam(this.group.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3)), 1.4);
      }
      if (k >= 1) this.state = 'away';
    } else if (this.state === 'away') {
      this.group.position.y = 36 + Math.sin(t * 0.8) * 1.2;
    }
  }
}

const PIECE_DEFS = [
  { name: 'hélice de secours', pos: [-21, 0, 7], line: 'Une hélice ! Elle tourne encore dans ma tête, elle.' },
  { name: 'réservoir d\u2019aether', pos: [11, 0, 24], line: 'Réservoir d\u2019aether localisé. À manipuler avec délicatesse. Ou pas.' },
  { name: 'régulateur de pression', pos: [-7, 0, -30], line: 'Le régulateur ! Sans lui, on décolle… horizontalement.' },
];

export function createPieces(scene, gearMaterial, sfx, fx, manager) {
  const pieces = [];
  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0xffc060, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xd9a441, emissive: 0xffa030, emissiveIntensity: 1.6, roughness: 0.35, metalness: 0.9,
  });
  for (const def of PIECE_DEFS) {
    const g = new THREE.Group();
    g.position.set(def.pos[0], 0, def.pos[2]);
    g.visible = false;

    const core = makeGear(10, 0.5, 0.14, coreMat);
    core.position.y = 0.85;
    core.raycast = () => {};
    g.add(core);

    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 60, 12, 1, true), beaconMat);
    beam.position.y = 30;
    beam.raycast = () => {};
    g.add(beam);

    const halo = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.25, 26), new THREE.MeshBasicMaterial({
      color: 0xffc060, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false,
    }));
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.06;
    halo.raycast = () => {};
    g.add(halo);

    const light = new THREE.PointLight(0xffb050, 8, 14, 2);
    light.position.y = 1.4;
    g.add(light);

    scene.add(g);
    pieces.push({ ...def, group: g, core, halo, light, taken: false });
  }

  return {
    pieces,
    reveal() { for (const p of pieces) p.group.visible = !p.taken; },
    collect(p) {
      p.taken = true;
      p.group.visible = false;
      fx.burstSparks(p.group.position.clone().add(new THREE.Vector3(0, 1, 0)), 16, 3.2);
      fx.puffSteam(p.group.position.clone().add(new THREE.Vector3(0, 1, 0)), 1.4);
      sfx.upgrade();
    },
    update(dt, t) {
      for (const p of pieces) {
        if (p.taken || !p.group.visible) continue;
        p.core.rotation.z += 0.9 * dt;
        p.core.position.y = 0.85 + Math.sin(t * 2 + p.pos[0]) * 0.12;
        p.halo.rotation.z += 0.4 * dt;
        p.halo.scale.setScalar(1 + Math.sin(t * 3 + p.pos[2]) * 0.12);
        p.light.intensity = 7 + Math.sin(t * 4.2) * 2.5;
      }
    },
    remaining() { return pieces.filter((p) => !p.taken).length; },
    nearest(pos, maxDist) {
      let best = null, bestD = maxDist;
      for (const p of pieces) {
        if (p.taken) continue;
        const d = Math.hypot(p.group.position.x - pos.x, p.group.position.z - pos.z);
        if (d < bestD) { bestD = d; best = p; }
      }
      return best;
    },
  };
}

const BONUS_DEFS = [
  { name: 'boustrophéon', pos: [30, 0, -6], line: 'Un boustrophéon ! Posé là comme un bouton de gilet.' },
  { name: 'boustrophéon', pos: [-16, 0, -24], line: 'Celui-ci ronronne. Les engrenages, ça ronronne. Parfois.' },
  { name: 'boustrophéon', pos: [4, 0, 33], line: 'Trouvé ! La Reine collectionne moins bien que vous.' },
  { name: 'boustrophéon', pos: [-31, 0, 15], line: 'Il était caché sous la poussière. De la poussière de qualité.' },
  { name: 'boustrophéon', pos: [22, 0, 26], line: 'Ça fait un de plus. Le compteur, il chauffe.' },
  { name: 'boustrophéon', pos: [-24, 0, -38], line: 'Le dernier du quartier ? Non, j\’exagère. Il en reste.' },
];

export function createBonuses(scene, sfx, fx) {
  const bonuses = [];
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xd9a441, emissive: 0xffa030, emissiveIntensity: 1.3, roughness: 0.35, metalness: 0.9,
  });
  for (const def of BONUS_DEFS) {
    const g = new THREE.Group();
    g.position.set(def.pos[0], 0, def.pos[2]);
    const core = makeGear(8, 0.32, 0.1, glowMat);
    core.position.y = 0.75;
    core.raycast = () => {};
    g.add(core);
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.72, 22), new THREE.MeshBasicMaterial({
      color: 0xffc060, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false,
    }));
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.05;
    halo.raycast = () => {};
    g.add(halo);
    const light = new THREE.PointLight(0xffb050, 5, 10, 2);
    light.position.y = 1;
    g.add(light);
    scene.add(g);
    bonuses.push({ ...def, group: g, core, halo, light, taken: false });
  }
  return {
    bonuses,
    got() { return bonuses.filter((b) => b.taken).length; },
    total() { return bonuses.length; },
    collect(b) {
      b.taken = true;
      b.group.visible = false;
      fx.burstSparks(b.group.position.clone().add(new THREE.Vector3(0, 0.8, 0)), 12, 2.4);
      sfx.upgrade();
    },
    update(dt, t) {
      for (const b of bonuses) {
        if (b.taken || !b.group.visible) continue;
        b.core.rotation.z += 1.1 * dt;
        b.core.position.y = 0.75 + Math.sin(t * 2.4 + b.pos[0]) * 0.09;
        b.halo.rotation.z += 0.5 * dt;
        b.light.intensity = 4 + Math.sin(t * 3.6 + b.pos[2]) * 1.6;
      }
    },
    nearest(pos, maxDist) {
      let best = null, bestD = maxDist;
      for (const b of bonuses) {
        if (b.taken) continue;
        const d = Math.hypot(b.group.position.x - pos.x, b.group.position.z - pos.z);
        if (d < bestD) { bestD = d; best = b; }
      }
      return best;
    },
  };
}
