import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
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

function thinAxis(size) {
  if (size.x <= size.y && size.x <= size.z) return 'x';
  if (size.y <= size.x && size.y <= size.z) return 'y';
  return 'z';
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

function makeBuilding(x, z, w, d, h, rotY, tex, rng) {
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

  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, h * 0.35, 4), wallMat);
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

  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return { group: g, collider: { x, z, r: Math.max(w, d) * 0.72 } };
}

export function createWorld(scene, textureLoader, maxAniso, gltfLoader) {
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

  groundTexRep(cobbTex);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(150, 150),
    new THREE.MeshStandardMaterial({
      map: cobbTex.map, normalMap: cobbTex.normalMap, roughnessMap: cobbTex.roughnessMap,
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

  let houseModel = null;
  let gearModel = null;
  let lanternModel = null;

  function groundTexRep(tex) {
    tex.map.repeat.set(26, 26);
    tex.normalMap.repeat.set(26, 26);
    tex.roughnessMap.repeat.set(26, 26);
  }

  function buildHouses() {
    if (built.houses) return;
    built.houses = true;
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2 + 0.24;
      const dist = 27 + rng() * 13;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      if (houseModel) {
        const house = houseModel.clone(true);
        const box0 = new THREE.Box3().setFromObject(house);
        const size0 = box0.getSize(new THREE.Vector3());
        const scale = (8.5 + rng() * 5.5) / Math.max(0.001, size0.y);
        house.scale.setScalar(scale);
        house.rotation.y = -a + Math.PI / 2 + (rng() - 0.5) * 0.5;
        house.position.set(0, -box0.min.y * scale, 0);
        const wrap = new THREE.Group();
        wrap.add(house);
        wrap.position.set(x, 0, z);
        wrap.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
            if (o.material) {
              o.material = o.material.clone();
              const tint = 0.72 + rng() * 0.38;
              o.material.color.setRGB(
                o.material.color.r * tint,
                o.material.color.g * tint * 0.96,
                o.material.color.b * tint * 0.88
              );
            }
          }
        });
        const box = new THREE.Box3().setFromObject(wrap);
        const size = box.getSize(new THREE.Vector3());
        group.add(wrap);
        colliders.push({ x, z, r: Math.max(size.x, size.z) * 0.42 });
      } else {
        const b = makeBuilding(x, z, 7 + rng() * 6, 7 + rng() * 5, 8 + rng() * 9, -a + Math.PI / 2, cobbTex, rng);
        group.add(b.group);
        colliders.push(b.collider);
      }
    }
    buildWallGears();
  }

  function buildWallGears() {
    if (!gearsReady) return;
    built.wallGears = true;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.5;
      const dist = 26 + rng() * 12;
      let gear;
      if (gearModel) {
        gear = gearModel.clone(true);
        const gs = gearModel.userData.size;
        const gscale = (1.6 + rng() * 1.6) / Math.max(gs.x, gs.y, gs.z);
        gear.scale.setScalar(gscale);
        gear.userData.spinAxis = gearModel.userData.thin;
      } else {
        gear = makeGear(10 + Math.floor(rng() * 8), 1.1 + rng() * 1.5, 0.24, i % 2 ? brassMat : copperMat);
        gear.userData.spinAxis = 'z';
      }
      gear.position.set(Math.cos(a) * dist, 3.2 + rng() * 2.8, Math.sin(a) * dist);
      gear.lookAt(0, gear.position.y, 0);
      gear.userData.spinSpeed = (rng() < 0.5 ? -1 : 1) * (0.25 + rng() * 0.5);
      group.add(gear);
      gears.push(gear);
    }
  }

  function buildGroundGears() {
    if (built.groundGears) return;
    built.groundGears = true;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.7;
      const d = 15 + rng() * 10;
      let gear;
      if (gearModel) {
        gear = gearModel.clone(true);
        const gs = gearModel.userData.size;
        const gscale = (2.2 + rng() * 1.4) / Math.max(gs.x, gs.y, gs.z);
        gear.scale.setScalar(gscale);
        gear.rotation.set(-Math.PI / 2, 0, rng() * Math.PI);
        gear.position.set(Math.cos(a) * d, 0.25, Math.sin(a) * d);
        gear.userData.spinAxis = null;
      } else {
        gear = makeGear(12, 1.6 + rng() * 1.2, 0.3, i % 2 ? brassMat : rustMat);
        gear.rotation.x = -Math.PI / 2;
        gear.position.set(Math.cos(a) * d, 0.3, Math.sin(a) * d);
        gear.userData.spinAxis = null;
      }
      gear.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      group.add(gear);
      gears.push(gear);
    }
  }

  function buildLanterns() {
    if (built.lanterns) return;
    built.lanterns = true;
    for (let i = 0; i < 7; i++) {
      const a = rng() * Math.PI * 2;
      const d = 9 + rng() * 15;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (lanternModel) {
        const g = new THREE.Group();
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.6, 8), darkIronMat);
        pole.position.y = 1.8;
        pole.castShadow = true;
        g.add(pole);
        const lantern = lanternModel.clone(true);
        const box0 = new THREE.Box3().setFromObject(lantern);
        const size0 = box0.getSize(new THREE.Vector3());
        const scale = 0.85 / Math.max(0.001, size0.y);
        lantern.scale.setScalar(scale);
        lantern.position.y = 3.35 - box0.min.y * scale;
        lantern.traverse((o) => { if (o.isMesh) o.castShadow = true; });
        g.add(lantern);
        const light = new THREE.PointLight(0xff9c3a, 14, 20, 2);
        light.position.y = 3.7;
        g.add(light);
        g.position.set(x, 0, z);
        group.add(g);
      } else {
        const lamp = makeLamp(x, z, darkIronMat, brassMat);
        group.add(lamp.group);
      }
    }
  }

  const built = { houses: false, wallGears: false, groundGears: false, lanterns: false };
  let gearsReady = true;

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
  }
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), new THREE.MeshStandardMaterial({
    color: 0xffcc88, emissive: 0xffc060, emissiveIntensity: 4.5, roughness: 0.2, metalness: 0.4,
  }));
  orb.position.y = 6.6;
  conduit.add(orb);
  const conduitLight = new THREE.PointLight(0xff9440, 26, 34, 2);
  conduitLight.position.y = 5.5;
  conduit.add(conduitLight);
  group.add(conduit);
  colliders.push({ x: 0, z: 0, r: 3.4 });

  if (gltfLoader) {
    gltfLoader.load(
      ASSET('assets/house_opt.glb'),
      (gltf) => { houseModel = gltf.scene; buildHouses(); },
      undefined,
      () => { houseModel = null; buildHouses(); }
    );
    gltfLoader.load(
      ASSET('assets/gear_opt.glb'),
      (gltf) => {
        gearModel = gltf.scene;
        gearModel.traverse((o) => {
          if (o.isMesh && o.material) {
            o.material.roughness = 0.42;
            o.material.metalness = 0.88;
            o.material.roughnessMap = null;
            o.material.metalnessMap = null;
            o.material.color.setRGB(0.93, 0.72, 0.34);
            o.material.needsUpdate = true;
          }
        });
        const box = new THREE.Box3().setFromObject(gearModel);
        const size = box.getSize(new THREE.Vector3());
        gearModel.userData.size = size;
        gearModel.userData.thin = thinAxis(size);
        buildGroundGears();
        buildWallGears();
      },
      undefined,
      () => { gearModel = null; buildGroundGears(); buildWallGears(); }
    );
    new GLTFLoader().load(
      ASSET('assets/lantern_opt.glb'),
      (gltf) => { lanternModel = gltf.scene; buildLanterns(); },
      undefined,
      () => { lanternModel = null; buildLanterns(); }
    );
  } else {
    buildHouses();
    buildGroundGears();
    buildLanterns();
  }

  for (let i = 0; i < 3; i++) {
    const a = rng() * Math.PI * 2;
    const d = 12 + rng() * 10;
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 2.2 + rng(), 10), rustMat);
    vent.position.set(Math.cos(a) * d, 1.1, Math.sin(a) * d);
    vent.castShadow = true;
    group.add(vent);
    steamSources.push(new THREE.Vector3(vent.position.x, 2.4 + rng(), vent.position.z));
  }

  return {
    group, colliders, gears, steamSources, conduit, orb,
    update(dt, t) {
      for (const g of gears) {
        const axis = g.userData.spinAxis || 'z';
        g.rotation[axis] += (g.userData.spinSpeed || 0.4) * dt;
      }
      orb.rotation.y += 0.5 * dt;
      orb.rotation.x += 0.3 * dt;
      conduitLight.intensity = 24 + Math.sin(t * 2.4) * 5;
      coreMat.emissiveIntensity = 2.4 + Math.sin(t * 2.4) * 0.8;
    },
  };
}
