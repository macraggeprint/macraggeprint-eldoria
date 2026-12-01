import * as THREE from 'three';

export function makeRadialTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.4, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeGearTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8a8a8a';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let i = 0; i < 900; i++) {
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 4, 2 + Math.random() * 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

class ParticlePool {
  constructor(scene, texture, count, blending = THREE.NormalBlending, baseColor = 0xffffff) {
    this.items = [];
    for (let i = 0; i < count; i++) {
      const m = new THREE.SpriteMaterial({
        map: texture, transparent: true, opacity: 0, depthWrite: false,
        blending, color: baseColor,
      });
      const s = new THREE.Sprite(m);
      s.visible = false;
      s.raycast = () => {};
      scene.add(s);
      this.items.push({ sprite: s, life: 0, maxLife: 1, vel: new THREE.Vector3(), grow: 0, baseOpacity: 1, spin: 0 });
    }
    this.cursor = 0;
  }

  spawn({ pos, vel, life, size, color = null, grow = 0.4, opacity = 0.6, spin = 0 }) {
    const p = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    p.sprite.visible = true;
    p.sprite.position.copy(pos);
    p.sprite.scale.setScalar(size);
    p.sprite.material.rotation = Math.random() * Math.PI * 2;
    if (color !== null) p.sprite.material.color.set(color);
    p.vel.copy(vel);
    p.life = life; p.maxLife = life;
    p.grow = grow; p.baseOpacity = opacity; p.spin = spin;
    p.sprite.material.opacity = opacity;
  }

  update(dt) {
    for (const p of this.items) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.sprite.visible = false; p.sprite.material.opacity = 0; continue; }
      const k = p.life / p.maxLife;
      p.sprite.position.addScaledVector(p.vel, dt);
      p.sprite.scale.addScalar(p.grow * dt);
      p.sprite.material.rotation += p.spin * dt;
      p.sprite.material.opacity = p.baseOpacity * Math.min(1, k * 2.2);
    }
  }
}

export class FX {
  constructor(scene) {
    this.scene = scene;
    this.steamTex = makeRadialTexture('rgba(255,250,240,0.9)', 'rgba(255,250,240,0)');
    this.sparkTex = makeRadialTexture('rgba(255,230,150,1)', 'rgba(255,120,30,0)');
    this.smokeTex = makeRadialTexture('rgba(60,55,50,0.85)', 'rgba(60,55,50,0)');
    this.steam = new ParticlePool(scene, this.steamTex, 90, THREE.NormalBlending);
    this.sparks = new ParticlePool(scene, this.sparkTex, 110, THREE.AdditiveBlending, 0xffcc77);
    this.smoke = new ParticlePool(scene, this.smokeTex, 60, THREE.NormalBlending);
    this.flashLight = new THREE.PointLight(0xffc060, 0, 14, 2);
    scene.add(this.flashLight);
    this.flashT = 0;
  }

  puffSteam(pos, n = 5, spread = 0.25, rise = 1.4, size = 0.5) {
    for (let i = 0; i < n; i++) {
      this.steam.spawn({
        pos: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * spread, Math.random() * 0.1, (Math.random() - 0.5) * spread)),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.5, rise * (0.7 + Math.random() * 0.6), (Math.random() - 0.5) * 0.5),
        life: 1.2 + Math.random() * 0.9,
        size: size * (0.7 + Math.random() * 0.6),
        grow: 0.9, opacity: 0.32,
      });
    }
  }

  puffSmoke(pos, n = 6) {
    for (let i = 0; i < n; i++) {
      this.smoke.spawn({
        pos: pos.clone(),
        vel: new THREE.Vector3((Math.random() - 0.5) * 2.4, 0.8 + Math.random() * 1.8, (Math.random() - 0.5) * 2.4),
        life: 1.4 + Math.random() * 0.8,
        size: 0.7, grow: 1.6, opacity: 0.5,
      });
    }
  }

  burstSparks(pos, n = 12, power = 4) {
    for (let i = 0; i < n; i++) {
      this.sparks.spawn({
        pos: pos.clone(),
        vel: new THREE.Vector3((Math.random() - 0.5) * power, Math.random() * power * 0.9, (Math.random() - 0.5) * power),
        life: 0.28 + Math.random() * 0.3,
        size: 0.08 + Math.random() * 0.1, grow: -0.08, opacity: 0.95,
      });
    }
  }

  muzzleFlash(pos) {
    this.sparks.spawn({ pos, vel: new THREE.Vector3(), life: 0.06, size: 0.55, grow: 1.5, opacity: 1 });
    this.sparks.spawn({ pos, vel: new THREE.Vector3(), life: 0.045, size: 0.9, grow: 0.5, opacity: 0.7 });
    this.flashLight.position.copy(pos);
    this.flashLight.intensity = 40;
    this.flashT = 0.07;
  }

  explosionFlash(pos) {
    this.flashLight.position.copy(pos);
    this.flashLight.intensity = 90;
    this.flashT = 0.16;
  }

  update(dt) {
    this.steam.update(dt);
    this.sparks.update(dt);
    this.smoke.update(dt);
    if (this.flashT > 0) {
      this.flashT -= dt;
      this.flashLight.intensity *= Math.max(0, 1 - dt * 22);
      if (this.flashT <= 0) this.flashLight.intensity = 0;
    }
  }
}
