import * as THREE from 'three';
import { ASSET } from './assets.js';

function gearShape(teeth = 12, rOuter = 1, toothDepth = 0.16, rInner = 0.32) {
  const pts = [];
  const N = teeth * 2;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2;
    const a1 = ((i + 0.5) / N) * Math.PI * 2;
    const r = (i % 2 === 0) ? rOuter : rOuter - toothDepth;
    pts.push(new THREE.Vector2(Math.cos(a0) * r, Math.sin(a0) * r));
    pts.push(new THREE.Vector2(Math.cos(a1) * r, Math.sin(a1) * r));
  }
  const shape = new THREE.Shape(pts);
  const hole = new THREE.Path();
  hole.absarc(0, 0, rInner, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  return shape;
}

export function makeGear(teeth, r, thickness, material) {
  const geo = new THREE.ExtrudeGeometry(gearShape(teeth, r, r * 0.16, r * 0.3), {
    depth: thickness, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1, curveSegments: 6,
  });
  geo.translate(0, 0, -thickness / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function pipeRun(points, radius, material, colliders = null) {
  const group = new THREE.Group();
  for (let i = 0; i < points.length - 1; i++) {
    const a = new THREE.Vector3(...points[i]);
    const b = new THREE.Vector3(...points[i + 1]);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const geo = new THREE.CylinderGeometry(radius, radius, len, 10);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    mesh.castShadow = true;
    group.add(mesh);
    const flange = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.25, radius * 0.22, 8, 14), material);
    flange.position.copy(a);
    flange.quaternion.copy(mesh.quaternion);
    flange.rotateX(Math.PI / 2);
    group.add(flange);
  }
  return group;
}

function makeLamp(x, z, mat, brass) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 4.2, 8), brass);
  pole.position.y = 2.1;
  pole.castShadow = true;
  g.add(pole);
  const lantern = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.34),
    new THREE.MeshStandardMaterial({ color: 0x33160a, emissive: 0xffa030, emissiveIntensity: 3.2, roughness: 0.4 })
  );
  lantern.position.y = 4.35;
  g.add(lantern);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.34, 4), mat);
  cap.position.y = 4.85;
  cap.rotation.y = Math.PI / 4;
  g.add(cap);
  const light = new THREE.PointLight(0xff9c3a, 14, 22, 2);
  light.position.y = 4.3;
  g.add(light);
  g.position.set(x, 0, z);
  return { group: g, light };
}

function makeBuilding(x, z, w, d, h, rotY, tex, metalMat, roofMat, rng) {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({
    map: tex.map, normalMap: tex.normalMap, roughnessMap: tex.roughnessMap,
    roughness: 0.95, metalness: 0.02, color: 0x9a8874,
  });
  wallMat.map.repeat.set(Math.max(1, Math.round(w / 3)), Math.max(1, Math.round(h / 3)));
  wallMat.normalMap.repeat.copy(wallMat.map.repeat);
  wallMat.roughnessMap.repeat.copy(wallMat.map.repeat);

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  body.position.y = h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, h * 0.35, 4), roofMat);
  roof.position.y = h + h * 0.17;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  g.add(roof);

  const winMat = new THREE.MeshStandardMaterial({
    color: 0x1a0f06, emissive: 0xffb340, emissiveIntensity: 2.2 + rng() * 1.6, roughness: 0.35, metalness: 0.1,
  });
  const winGeo = new THREE.PlaneGeometry(0.7, 1.15);
  const floors = Math.max(1, Math.floor(h / 3.4));
  const cols = Math.max(2, Math.floor(w / 2.6));
  for (let f = 0; f < floors; f++) {
    for (let c = 0; c < cols; c++) {
      if (rng() < 0.22) continue;
      const win = new THREE.Mesh(winGeo, winMat);
      const wx = -w / 2 + (c + 0.5) * (w / cols);
      const wy = 1.9 + f * 3.4;
      win.position.set(wx, wy, d / 2 + 0.03);
      g.add(win);
      const win2 = win.clone();
      win2.position.z = -d / 2 - 0.03;
      win2.rotation.y = Math.PI;
      g.add(win2);
    }
  }

  const pipes = pipeRun(
    [[-w / 2 - 0.12, 0.4, d / 2 + 0.12], [-w / 2 - 0.12, h * 0.85, d / 2 + 0.12], [w / 2 + 0.12, h * 0.85, d / 2 + 0.12]],
    0.09, metalMat
  );
  g.add(pipes);

  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return { group: g, collider: { x, z, r: Math.max(w, d) * 0.72 } };
}

export function createWorld(scene, textureLoader, maxAniso) {
  const rng = (() => { let s = 20251102; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

  const load = (name, srgb) => {
    const t = textureLoader.load(ASSET(`assets/tex/${name}`));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  const cobbTex = {
    map: load('cobblestone_floor_03_diff.jpg', true),
    normalMap: load('cobblestone_floor_03_nor_gl.jpg'),
    roughnessMap: load('cobblestone_floor_03_rough.jpg'),
  };
  const brickTex = {
    map: load('brick_wall_02_diff.jpg', true),
    normalMap: load('brick_wall_02_nor_gl.jpg'),
    roughnessMap: load('brick_wall_02_rough.jpg'),
  };

  const groundTex = cobbTex;
  groundTex.map.repeat.set(26, 26);
  groundTex.normalMap.repeat.set(26, 26);
  groundTex.roughnessMap.repeat.set(26, 26);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(150, 150),
    new THREE.MeshStandardMaterial({
      map: groundTex.map, normalMap: groundTex.normalMap, roughnessMap: groundTex.roughnessMap,
      roughness: 0.92, metalness: 0.04, color: 0x8f8478,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const metalTex = {
    map: load('rusty_metal_02_diff.jpg', true),
    normalMap: load('rusty_metal_02_nor_gl.jpg'),
    roughnessMap: load('rusty_metal_02_rough.jpg'),
  };
  const rustMat = new THREE.MeshStandardMaterial({
    map: metalTex.map, normalMap: metalTex.normalMap, roughnessMap: metalTex.roughnessMap,
    roughness: 0.82, metalness: 0.55, color: 0xa06a45,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9992e, roughness: 0.32, metalness: 0.95 });
  const copperMat = new THREE.MeshStandardMaterial({ color: 0xa5642c, roughness: 0.4, metalness: 0.9 });
  const darkIronMat = new THREE.MeshStandardMaterial({ color: 0x2e2620, roughness: 0.6, metalness: 0.8 });

  const colliders = [];
  const gears = [];
  const steamSources = [];
  const group = new THREE.Group();
  scene.add(group);

  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.22;
    const dist = 30 + rng() * 12;
    const w = 7 + rng() * 7, d = 7 + rng() * 6, h = 9 + rng() * 12;
    const b = makeBuilding(Math.cos(a) * dist, Math.sin(a) * dist, w, d, h, a + Math.PI / 2 + (rng() - 0.5) * 0.4, brickTex, rustMat, darkIronMat, rng);
    group.add(b.group);
    colliders.push(b.collider);
    if (rng() < 0.55) {
      const gear = makeGear(10 + Math.floor(rng() * 8), 1.1 + rng() * 1.5, 0.24, i % 2 ? brassMat : copperMat);
      gear.position.set(Math.cos(a) * (dist - Math.max(w, d) / 2 - 0.3), 3.5 + rng() * (h - 4), Math.sin(a) * (dist - Math.max(w, d) / 2 - 0.3));
      gear.rotation.y = -a + Math.PI / 2;
      gear.userData.spinSpeed = (rng() < 0.5 ? -1 : 1) * (0.25 + rng() * 0.5);
      group.add(gear);
      gears.push(gear);
    }
    if (rng() < 0.5) {
      const pipe = pipeRun(
        [[Math.cos(a) * (dist - 1), 0.5, Math.sin(a) * (dist - 1)], [Math.cos(a) * (dist - 1), 6 + rng() * 4, Math.sin(a) * (dist - 1)]],
        0.14, rustMat
      );
      group.add(pipe);
      steamSources.push(new THREE.Vector3(Math.cos(a) * (dist - 1), 6.5 + rng() * 3, Math.sin(a) * (dist - 1)));
    }
  }

  const conduit = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.7, 0.7, 24), rustMat);
  base.position.y = 0.35;
  base.receiveShadow = true;
  base.castShadow = true;
  conduit.add(base);
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.15, 5.4, 18), copperMat);
  column.position.y = 3.4;
  column.castShadow = true;
  conduit.add(column);
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x301505, emissive: 0xff8830, emissiveIntensity: 2.6, roughness: 0.4 });
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05 - i * 0.16, 0.07, 10, 36), coreMat);
    ring.position.y = 2.2 + i * 1.15;
    ring.rotation.x = Math.PI / 2;
    conduit.add(ring);
    const gr = makeGear(9, 1.45 - i * 0.22, 0.16, i % 2 ? brassMat : rustMat);
    gr.position.set(1.55, 2.1 + i * 1.35, 0);
    gr.rotation.y = Math.PI / 2;
    gr.userData.spinSpeed = (i % 2 ? -1 : 1) * 0.7;
    conduit.add(gr);
    gears.push(gr);
  }
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), new THREE.MeshStandardMaterial({
    color: 0xffcc88, emissive: 0xffc060, emissiveIntensity: 4.5, roughness: 0.2, metalness: 0.4,
  }));
  orb.position.y = 6.6;
  conduit.add(orb);
  const conduitLight = new THREE.PointLight(0xff9440, 26, 34, 2);
  conduitLight.position.y = 5.5;
  conduit.add(conduitLight);
  conduit.position.set(0, 0, 0);
  group.add(conduit);
  colliders.push({ x: 0, z: 0, r: 3.4 });
  gears.push(orb);

  for (let i = 0; i < 6; i++) {
    const a = rng() * Math.PI * 2;
    const d = 9 + rng() * 14;
    const lamp = makeLamp(Math.cos(a) * d, Math.sin(a) * d, darkIronMat, brassMat);
    group.add(lamp.group);
  }

  const crateMat = new THREE.MeshStandardMaterial({
    map: metalTex.map, normalMap: metalTex.normalMap, roughnessMap: metalTex.roughnessMap,
    roughness: 0.85, metalness: 0.45, color: 0x8a6a4a,
  });
  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2;
    const d = 6 + rng() * 20;
    const s = 0.6 + rng() * 0.9;
    const crate = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), crateMat);
    crate.position.set(Math.cos(a) * d, s / 2, Math.sin(a) * d);
    crate.rotation.y = rng() * Math.PI;
    crate.castShadow = true;
    crate.receiveShadow = true;
    group.add(crate);
    if (rng() < 0.5) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.05, 14), rustMat);
      barrel.position.set(crate.position.x + 0.9 * (rng() - 0.5), 0.53, crate.position.z + 0.9 * (rng() - 0.5));
      barrel.castShadow = true;
      barrel.receiveShadow = true;
      group.add(barrel);
      colliders.push({ x: barrel.position.x, z: barrel.position.z, r: 0.6 });
    }
    colliders.push({ x: crate.position.x, z: crate.position.z, r: s * 0.8 });
  }

  return {
    group, colliders, gears, steamSources, conduit, orb,
    update(dt, t) {
      for (const g of gears) {
        const axis = g.userData.spinSpeed !== undefined ? 'z' : 'z';
        g.rotation[axis] += (g.userData.spinSpeed || 0.4) * dt;
      }
      orb.rotation.y += 0.5 * dt;
      orb.rotation.x += 0.3 * dt;
      conduitLight.intensity = 24 + Math.sin(t * 2.4) * 5;
      coreMat.emissiveIntensity = 2.4 + Math.sin(t * 2.4) * 0.8;
    },
  };
}
