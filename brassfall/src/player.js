import * as THREE from 'three';

const EMPTY_KEYS = new Set();

export class Player {
  constructor(camera, dom, sfx) {
    this.camera = camera;
    this.dom = dom;
    this.sfx = sfx;
    this.pos = new THREE.Vector3(0, 1.7, 14);
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = true;
    this.hp = 100;
    this.maxHp = 100;
    this.bobPhase = 0;
    this.bobAmp = 0;
    this.stepAcc = 0;
    this.enabled = false;
    this.canMove = true;
    this.keys = new Set();
    this.mouse = { dx: 0, dy: 0 };
    this.touch = { mx: 0, mz: 0, jump: false, sprint: false };
    this.sensitivity = 0.0021;
    this.lastStepSign = 1;
    this.onFootstep = null;
    this.speed2D = 0;

    document.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) e.preventDefault();
    });
    document.addEventListener('keyup', (e) => this.keys.delete(e.code));
    document.addEventListener('mousemove', (e) => {
      if (!this.enabled || document.pointerLockElement !== this.dom) return;
      this.mouse.dx += e.movementX;
      this.mouse.dy += e.movementY;
    });
  }

  look(dx, dy) {
    this.mouse.dx += dx;
    this.mouse.dy += dy;
  }

  forward() {
    return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  aimOrigin() {
    return this.camera.position.clone();
  }

  aimDir(spread = 0) {
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(this.camera.rotation).normalize();
    if (spread > 0) {
      dir.x += (Math.random() - 0.5) * spread;
      dir.y += (Math.random() - 0.5) * spread;
      dir.z += (Math.random() - 0.5) * spread;
      dir.normalize();
    }
    return dir;
  }

  damage(amount) {
    this.hp = Math.max(0, this.hp - amount);
    return this.hp <= 0;
  }

  heal(amount) {
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  update(dt, colliders) {
    if (this.mouse.dx !== 0 || this.mouse.dy !== 0) {
      this.yaw -= this.mouse.dx * this.sensitivity;
      this.pitch -= this.mouse.dy * this.sensitivity;
      this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
      this.mouse.dx = 0;
      this.mouse.dy = 0;
    }

    const k = this.canMove ? this.keys : EMPTY_KEYS;
    let mx = 0, mz = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) mz -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) mz += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
    if (this.canMove) {
      mx += this.touch.mx;
      mz += this.touch.mz;
      mx = Math.max(-1, Math.min(1, mx));
      mz = Math.max(-1, Math.min(1, mz));
    }

    const sprint = k.has('ShiftLeft') || k.has('ShiftRight') || this.touch.sprint;
    const speed = sprint ? 7.2 : 4.4;

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wishX = (mx * cos + mz * sin) ;
    const wishZ = (-mx * sin + mz * cos);
    const wish = new THREE.Vector3(wishX, 0, wishZ);
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(speed);

    const smooth = this.onGround ? 10 : 3;
    this.vel.x += (wish.x - this.vel.x) * Math.min(1, smooth * dt);
    this.vel.z += (wish.z - this.vel.z) * Math.min(1, smooth * dt);
    this.vel.y -= 22 * dt;

    if (this.onGround && (k.has('Space') || this.touch.jump)) {
      this.vel.y = 7.6;
      this.onGround = false;
      this.sfx.jump();
    }

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.pos.y += this.vel.y * dt;

    if (this.pos.y <= 1.7) {
      if (!this.onGround && this.vel.y < -6) this.sfx.step();
      this.pos.y = 1.7;
      this.vel.y = 0;
      this.onGround = true;
    }

    for (const c of colliders) {
      const dx = this.pos.x - c.x;
      const dz = this.pos.z - c.z;
      const d = Math.hypot(dx, dz);
      const min = c.r + 0.42;
      if (d < min && d > 0.0001) {
        const push = (min - d) / d;
        this.pos.x += dx * push;
        this.pos.z += dz * push;
      }
    }

    const dist = Math.hypot(this.pos.x, this.pos.z);
    if (dist > 58) {
      this.pos.x *= 58 / dist;
      this.pos.z *= 58 / dist;
    }

    const speed2D = Math.hypot(this.vel.x, this.vel.z);
    this.speed2D = speed2D;
    const target = this.onGround ? Math.min(1, speed2D / 6) : 0;
    this.bobAmp += (target - this.bobAmp) * Math.min(1, 8 * dt);
    this.bobPhase += speed2D * dt * 1.85;

    const stepSign = Math.sin(this.bobPhase) > 0 ? 1 : -1;
    if (this.onGround && stepSign !== this.lastStepSign && speed2D > 1.2) {
      this.lastStepSign = stepSign;
      this.sfx.step();
      if (this.onFootstep) this.onFootstep();
    }

    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.z = Math.sin(this.bobPhase) * 0.0035 * this.bobAmp;
    this.camera.position.set(
      this.pos.x,
      this.pos.y + Math.abs(Math.sin(this.bobPhase)) * 0.055 * this.bobAmp,
      this.pos.z
    );
  }
}
