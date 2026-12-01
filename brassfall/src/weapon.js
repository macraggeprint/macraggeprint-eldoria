import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ASSET } from './assets.js';

// Le pistolet steampunk (PixelLabs / Pixabay) : bouche du canon vers -X dans son repère d'origine.
const GUN_YAW = -Math.PI / 2;

export class Weapon {
  constructor(camera, sfx, fx) {
    this.camera = camera;
    this.sfx = sfx;
    this.fx = fx;
    this.root = new THREE.Group();
    camera.add(this.root);

    this.state = 'ready';
    this.ammo = 6;
    this.magSize = 6;
    this.lastShot = -10;
    this.fireInterval = 0.17;
    this.recoil = 0;
    this.recoilVel = 0;
    this.swayX = 0;
    this.swayY = 0;
    this.bobT = 0;
    this.reloadT = 0;
    this.reloadDur = 1.75;
    this.ads = 0;
    this.wantAds = false;
    this.baseFov = 75;
    this.onShot = null;
    this.onDryFire = null;
    this.onReload = null;
    this.gun = null;
    this.flashSprite = null;
  }

  load(loadingManager, onDone) {
    const loader = new GLTFLoader(loadingManager);
    loader.load(ASSET('assets/pistol_opt.glb'), (gltf) => {
      const gun = gltf.scene;
      gun.traverse((o) => {
        if (o.isMesh || o.isSprite) {
          o.castShadow = false;
          o.receiveShadow = false;
          o.frustumCulled = false;
          o.raycast = () => {};
        }
      });
      const box = new THREE.Box3().setFromObject(gun);
      const size = box.getSize(new THREE.Vector3());
      const scale = 0.44 / Math.max(size.x, size.y, size.z);
      const holder = new THREE.Group();
      holder.add(gun);
      gun.rotation.y = GUN_YAW;
      gun.position.y = -box.min.y * scale;
      holder.scale.setScalar(scale);
      const front = new THREE.Object3D();
      front.position.set(0, size.y * scale * 0.55, box.min.x * scale);
      holder.add(front);
      this.gun = holder;
      this.muzzle = front;
      this.root.add(holder);

      const flashTex = this.fx.sparkTex;
      const m = new THREE.SpriteMaterial({ map: flashTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd090 });
      this.flashSprite = new THREE.Sprite(m);
      this.flashSprite.scale.setScalar(0.5);
      this.flashSprite.visible = false;
      front.add(this.flashSprite);

      this.basePos = new THREE.Vector3(0.30, -0.28, -0.62);
      this.baseRot = new THREE.Euler(0.02, -0.07, 0.04);
      this.adsPos = new THREE.Vector3(0.0, -0.175, -0.46);
      this.adsRot = new THREE.Euler(0, 0, 0);
      if (onDone) onDone();
    });
  }

  get spread() {
    return 0.012 * (1 - this.ads * 0.75) + this.recoil * 0.02;
  }

  canFire(now) {
    return this.state === 'ready' && this.ammo > 0 && now - this.lastShot > this.fireInterval;
  }

  fire(now) {
    if (this.state !== 'ready') return false;
    if (this.ammo <= 0) {
      if (now - this.lastShot > 0.3) {
        this.lastShot = now;
        this.sfx.dryFire();
        if (this.onDryFire) this.onDryFire();
      }
      return false;
    }
    if (now - this.lastShot <= this.fireInterval) return false;
    this.lastShot = now;
    this.ammo--;

    this.recoilVel += 4.6;
    this.sfx.shot();

    const muzzleWorld = this.muzzle.getWorldPosition(new THREE.Vector3());
    this.fx.muzzleFlash(muzzleWorld);
    this.fx.puffSmoke(muzzleWorld, 2);
    if (this.flashSprite) {
      this.flashSprite.visible = true;
      this.flashSprite.material.opacity = 1;
      this.flashSprite.material.rotation = Math.random() * Math.PI * 2;
    }
    if (this.onShot) this.onShot();
    return true;
  }

  startReload() {
    if (this.state !== 'ready' || this.ammo === this.magSize) return false;
    this.state = 'reloading';
    this.reloadT = 0;
    this.sfx.reloadSeq();
    if (this.onReload) this.onReload();
    return true;
  }

  update(dt, now, playerSpeed, mouseDX, mouseDY) {
    if (!this.gun) return;

    this.recoilVel -= this.recoil * 60 * dt;
    this.recoilVel *= Math.max(0, 1 - 9 * dt);
    this.recoil += this.recoilVel * dt;

    this.swayX += ((-mouseDX * 0.0016) - this.swayX) * Math.min(1, 10 * dt);
    this.swayY += ((-mouseDY * 0.0016) - this.swayY) * Math.min(1, 10 * dt);
    this.swayX = THREE.MathUtils.clamp(this.swayX, -0.06, 0.06);
    this.swayY = THREE.MathUtils.clamp(this.swayY, -0.06, 0.06);

    this.bobT += dt * (4 + playerSpeed * 1.6);
    const bobX = Math.sin(this.bobT) * 0.012 * Math.min(1, playerSpeed / 4);
    const bobY = Math.abs(Math.cos(this.bobT)) * 0.014 * Math.min(1, playerSpeed / 4);

    this.ads += ((this.wantAds && this.state === 'ready' ? 1 : 0) - this.ads) * Math.min(1, 12 * dt);
    const targetFov = this.baseFov - this.ads * 22;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, 12 * dt);
      this.camera.updateProjectionMatrix();
    }

    const pos = new THREE.Vector3().lerpVectors(this.basePos, this.adsPos, this.ads);
    const rot = new THREE.Euler(
      THREE.MathUtils.lerp(this.baseRot.x, this.adsRot.x, this.ads),
      THREE.MathUtils.lerp(this.baseRot.y, this.adsRot.y, this.ads),
      THREE.MathUtils.lerp(this.baseRot.z, this.adsRot.z, this.ads)
    );

    if (this.state === 'reloading') {
      this.reloadT += dt;
      const k = this.reloadT / this.reloadDur;
      if (k >= 1) {
        this.state = 'ready';
        this.ammo = this.magSize;
      } else {
        const dip = Math.sin(Math.min(1, k * 1.25) * Math.PI);
        pos.y -= dip * 0.22;
        rot.x -= dip * 0.55;
        rot.z += dip * 0.35;
        const shake = (1 - Math.abs(k * 2 - 1)) * 0.02;
        pos.x += Math.sin(this.reloadT * 55) * shake;
        if (this.reloadT > 1.05 && this.reloadT - dt <= 1.05) {
          const wp = this.muzzle.getWorldPosition(new THREE.Vector3());
          this.fx.puffSteam(wp, 6, 0.15, 1.8, 0.35);
          this.sfx.steamPuff();
        }
      }
    }

    this.root.position.set(
      pos.x + this.swayX + bobX,
      pos.y + this.swayY - bobY - this.recoil * 0.035,
      pos.z + this.recoil * 0.09
    );
    this.root.rotation.set(
      rot.x + this.recoil * 0.28,
      rot.y + this.swayX * 1.4,
      rot.z - this.swayX * 2.2 + this.recoil * 0.06
    );

    if (this.flashSprite && this.flashSprite.visible) {
      this.flashSprite.material.opacity -= dt * 14;
      if (this.flashSprite.material.opacity <= 0) this.flashSprite.visible = false;
    }
  }
}
