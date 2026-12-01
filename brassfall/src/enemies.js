import * as THREE from 'three';

let nextId = 1;

function makeDrone(rustMat, brassMat, fx) {
  const g = new THREE.Group();

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 14), rustMat);
  body.scale.set(1, 0.85, 1);
  body.castShadow = true;
  g.add(body);

  const eye = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x220505, emissive: 0xff2a10, emissiveIntensity: 5, roughness: 0.3 })
  );
  eye.position.set(0, 0.02, 0.38);
  g.add(eye);

  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.045, 8, 26), brassMat);
  ring1.rotation.x = Math.PI / 2;
  g.add(ring1);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.03, 8, 26), brassMat);
  ring2.rotation.x = Math.PI / 2.6;
  g.add(ring2);

  const rotorHub = new THREE.Group();
  rotorHub.position.y = 0.52;
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.02, 0.1), brassMat);
    blade.rotation.y = (i / 3) * Math.PI * 2;
    rotorHub.add(blade);
  }
  g.add(rotorHub);

  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.3, 8), brassMat);
  chimney.position.set(0.15, 0.42, -0.12);
  chimney.rotation.z = -0.25;
  g.add(chimney);

  g.userData.hitRadius = 0.62;
  g.userData.rings = [ring1, ring2];
  g.userData.rotor = rotorHub;
  g.userData.eye = eye;
  return g;
}

export class Drone {
  constructor(scene, pos, player, sfx, fx, rustMat, brassMat) {
    this.id = nextId++;
    this.scene = scene;
    this.player = player;
    this.sfx = sfx;
    this.fx = fx;
    this.group = makeDrone(rustMat, brassMat, fx);
    this.group.position.copy(pos);
    this.hp = 3;
    this.dead = false;
    this.hoverT = Math.random() * 10;
    this.fireTimer = 2 + Math.random() * 2.5;
    this.strafe = Math.random() < 0.5 ? 1 : -1;
    this.projectiles = [];
    scene.add(this.group);
    this.group.traverse((o) => { o.userData.drone = this; });
  }

  takeHit(dmg, point) {
    this.hp -= dmg;
    this.fx.burstSparks(point || this.group.position, 10, 3.5);
    if (this.hp <= 0) {
      this.dead = true;
      this.fx.explosionFlash(this.group.position);
      this.fx.puffSmoke(this.group.position, 8);
      this.fx.burstSparks(this.group.position, 22, 7);
      this.sfx.explosion();
      this.scene.remove(this.group);
      return true;
    }
    this.sfx.clank(1.3 + Math.random() * 0.5);
    this.group.position.y += 0.15;
    return false;
  }

  update(dt, t, onPlayerHit) {
    if (this.dead) return;
    const g = this.group;
    this.hoverT += dt;

    const eye = this.group.userData.eye;
    if (eye) eye.material.emissiveIntensity = 3.5 + Math.sin(t * 9 + this.id) * 2;

    for (const ring of g.userData.rings) ring.rotation.z += dt * (1.2 + this.id * 0.1);
    g.userData.rotor.rotation.y += dt * 26;

    const toPlayer = new THREE.Vector3().subVectors(this.player.pos, g.position);
    toPlayer.y -= 0.35;
    const dist = toPlayer.length();
    const dir = toPlayer.clone().normalize();

    let vel = new THREE.Vector3();
    if (dist > 11) vel.addScaledVector(dir, 5.2);
    else if (dist < 7) vel.addScaledVector(dir, -3.4);
    const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(this.strafe * 1.7);
    vel.add(side);
    if (Math.random() < dt * 0.25) this.strafe *= -1;

    vel.y += Math.sin(this.hoverT * 2.6 + this.id) * 1.4;
    g.position.addScaledVector(vel, dt);
    g.position.y = THREE.MathUtils.clamp(g.position.y, 1.6, 12);

    const look = new THREE.Vector3(this.player.pos.x, g.position.y, this.player.pos.z);
    g.lookAt(look);

    this.fireTimer -= dt;
    if (this.fireTimer <= 0 && dist < 26) {
      this.fireTimer = 2.2 + Math.random() * 1.8;
      const proj = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.05, 0.22, 6),
        new THREE.MeshStandardMaterial({ color: 0x442200, emissive: 0xff7020, emissiveIntensity: 3, metalness: 0.8, roughness: 0.3 })
      );
      const aim = new THREE.Vector3().subVectors(this.player.pos, g.position).normalize();
      proj.position.copy(g.position).addScaledVector(aim, 0.5);
      proj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), aim);
      proj.raycast = () => {};
      this.scene.add(proj);
      this.projectiles.push({ mesh: proj, vel: aim.multiplyScalar(30), life: 3 });
      this.sfx.rivetFire();
      this.fx.burstSparks(proj.position, 3, 1.2);
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.y -= 3.5 * dt;
      p.mesh.rotateX(dt * 20);
      const hitPlayer = p.mesh.position.distanceTo(this.player.pos) < 0.75;
      if (hitPlayer) {
        onPlayerHit(9 + Math.random() * 4);
        this.fx.burstSparks(p.mesh.position, 6, 2.5);
      }
      if (hitPlayer || p.life <= 0 || p.mesh.position.y < 0.05) {
        if (!hitPlayer && p.mesh.position.y < 0.05) this.fx.burstSparks(p.mesh.position, 4, 2);
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  dispose() {
    this.scene.remove(this.group);
    for (const p of this.projectiles) this.scene.remove(p.mesh);
  }
}

export class DroneManager {
  constructor(scene, player, sfx, fx, rustMat, brassMat) {
    this.scene = scene;
    this.player = player;
    this.sfx = sfx;
    this.fx = fx;
    this.rustMat = rustMat;
    this.brassMat = brassMat;
    this.drones = [];
    this.debris = [];
    this.onAllDead = null;
    this.onKill = null;
  }

  get aliveCount() {
    return this.drones.filter((d) => !d.dead).length;
  }

  spawnWave(n, arenaRadius = 40) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = arenaRadius * (0.75 + Math.random() * 0.25);
      const pos = new THREE.Vector3(Math.cos(a) * d, 4 + Math.random() * 4, Math.sin(a) * d);
      const drone = new Drone(this.scene, pos, this.player, this.sfx, this.fx, this.rustMat, this.brassMat);
      this.drones.push(drone);
    }
  }

  update(dt, t) {
    for (const d of this.drones) {
      if (!d.dead) d.update(dt, t, (dmg) => this.onPlayerHit && this.onPlayerHit(dmg));
    }

    for (let i = this.debris.length - 1; i >= 0; i--) {
      const p = this.debris[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.y -= 14 * dt;
      p.mesh.rotation.x += p.spin.x * dt;
      p.mesh.rotation.y += p.spin.y * dt;
      if (p.mesh.position.y < p.rest) {
        p.mesh.position.y = p.rest;
        p.vel.multiplyScalar(0);
        p.spin.multiplyScalar(0.92);
        p.vel.y = 0;
      }
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.debris.splice(i, 1);
      }
    }
  }

  explodeDrone(drone, gearProto) {
    for (let i = 0; i < 5; i++) {
      const mesh = gearProto.clone();
      mesh.scale.setScalar(0.16 + Math.random() * 0.2);
      mesh.position.copy(drone.group.position);
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.debris.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 7, 3 + Math.random() * 4, (Math.random() - 0.5) * 7),
        spin: new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, 0),
        life: 4 + Math.random() * 2,
        rest: 0.15,
      });
    }
  }
}
