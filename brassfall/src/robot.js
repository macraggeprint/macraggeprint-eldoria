import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ASSET } from './assets.js';

const JOKES = [
  "Fait amusant : 87 % de moi est de la récupération. Les 13 % restants, c'est de l'espoir et de la graisse de phoque.",
  "Si j'explose, recycle-moi en portière de calèche volante. Je veux servir jusqu'au bout.",
  "J'ai baptisé ma soupape de sécurité « Gérard ». Quand il siffle, tout le monde comprend pourquoi.",
  "Rappel : je suis une unité d'assistance classe « Champagne ». Mon prédécesseur était classe « Pétanque ». Il a fini empalé sur une girouette.",
  "Mes antennes captent Radio Vapeur, la reine d'Angleterre en pyjama, et les pensées des pigeons. Les pigeons ne pensent qu'au pain.",
  "Analyse tactique : l'ennemi est en acier trempé. Nous, on est en acier… déterminé. Ça devrait le faire.",
  "Note pour le rapport : le capitaine a tiré six fois sur une cible. Cinq fois c'était du volontaire.",
  "Ma garantie constructeur court jusqu'à jeudi. Combattons vite.",
  "J'ai calculé nos chances de survie : 12 %. J'arrondis à 100 par politesse.",
  "Détecté : cafetière hostile à 200 mètres. Je blague. Ou pas. Rechargez quand même.",
];

export class Robot {
  constructor(scene, sfx, fx, onSpeak) {
    this.scene = scene;
    this.sfx = sfx;
    this.fx = fx;
    this.onSpeak = onSpeak;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.ready = false;
    this.mode = 'hidden';
    this.talkT = 0;
    this.emote = null;
    this.emoteT = 0;
    this.faceYaw = 0;
    this.barkCooldown = 8;
    this.steamT = 3;
  }

  load(loadingManager, onDone) {
    const loader = new GLTFLoader(loadingManager);
    loader.load(ASSET('assets/robot_opt.glb'), (gltf) => {
      const model = gltf.scene;
      model.traverse((o) => {
        if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.raycast = () => {}; }
      });
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const scale = 1.12 / size.y;
      model.scale.setScalar(scale);
      model.position.y = -box.min.y * scale;
      this.group.add(model);
      this.height = size.y * scale;
      this.ready = true;
      if (onDone) onDone();
    });
  }

  speak(text, dur = 4.2) {
    if (this.onSpeak) this.onSpeak('CLIQUOT — unité d\'assistance', text, dur);
    this.sfx.beepMelody(560 + Math.random() * 140, 6, 0.08);
    this.talkT = dur;
    this.faceYaw = (Math.random() - 0.5) * 0.3;
  }

  joke() {
    this.speak(JOKES[Math.floor(Math.random() * JOKES.length)]);
  }

  doEmote(name) {
    this.emote = name;
    this.emoteT = 0;
  }

  show(pos) {
    this.group.visible = true;
    this.group.position.copy(pos);
    this.mode = 'idle';
  }

  followMode() {
    this.mode = 'follow';
  }

  hide() {
    this.group.visible = false;
    this.mode = 'hidden';
  }

  update(dt, t, playerPos, threatPos = null) {
    if (!this.ready || this.mode === 'hidden') return;
    const g = this.group;

    let moveDir = null;
    if (this.mode === 'follow') {
      const toPlayer = new THREE.Vector3().subVectors(playerPos, g.position);
      toPlayer.y = 0;
      const dist = toPlayer.length();
      if (dist > 2.8) {
        toPlayer.normalize();
        const sp = dist > 7 ? 6.2 : 3.4;
        g.position.addScaledVector(toPlayer, sp * dt);
        moveDir = toPlayer;
      } else if (dist < 1.6) {
        g.position.addScaledVector(toPlayer.normalize(), -1.6 * dt);
      }
      if (threatPos) {
        const toThreat = new THREE.Vector3().subVectors(threatPos, g.position);
        g.rotation.y = Math.atan2(toThreat.x, toThreat.z) * 0.35 + Math.atan2(toPlayer.x || 0.001, toPlayer.z || 0.001) * 0.65;
      } else if (moveDir) {
        g.rotation.y = Math.atan2(moveDir.x, moveDir.z);
      }
      this.barkCooldown -= dt;
      if (this.barkCooldown <= 0) {
        this.barkCooldown = 16 + Math.random() * 14;
        if (Math.random() < 0.5) this.joke();
        else this.speak("Réservoir de snark à 94 %. Tout va bien.", 3);
      }
    } else {
      g.rotation.y += Math.sin(t * 0.4) * 0.0006;
    }

    let y = 0;
    let roll = 0;
    let pitch = 0;
    if (moveDir) {
      const waddle = t * 11;
      y = Math.abs(Math.sin(waddle)) * 0.055;
      roll = Math.sin(waddle) * 0.075;
      pitch = 0.06;
      this.steamT -= dt;
      if (this.steamT <= 0) {
        this.steamT = 1.6 + Math.random();
        const top = g.position.clone();
        top.y += this.height * 0.98;
        this.fx.puffSteam(top, 2, 0.12, 1.1, 0.22);
      }
    } else {
      y = Math.sin(t * 1.6) * 0.012;
      roll = Math.sin(t * 1.3) * 0.015;
    }

    if (this.talkT > 0) {
      this.talkT -= dt;
      const talkWob = Math.sin(t * 14) * 0.05 * Math.min(1, this.talkT * 2);
      roll += talkWob;
      y += Math.abs(Math.sin(t * 7)) * 0.02;
    }

    if (this.emote) {
      this.emoteT += dt;
      const e = this.emote;
      if (e === 'hop') {
        y += Math.abs(Math.sin(this.emoteT * 9)) * 0.28 * Math.max(0, 1 - this.emoteT / 1.4);
        roll += Math.sin(this.emoteT * 9) * 0.1;
        if (this.emoteT > 1.4) this.emote = null;
      } else if (e === 'spin') {
        g.rotation.y += dt * 7;
        y += Math.abs(Math.sin(this.emoteT * 12)) * 0.1;
        if (this.emoteT > 1.6) { this.emote = null; }
      } else if (e === 'bow') {
        pitch += Math.sin(Math.min(Math.PI, this.emoteT * 2.2)) * 0.45;
        if (this.emoteT > 1.6) this.emote = null;
      }
    }

    g.position.y = y;
    g.rotation.z = roll;
    if (!this.emote || this.emote !== 'spin') g.rotation.x = pitch;

    if (this.emote === 'spin' && Math.random() < dt * 14) {
      const top = g.position.clone();
      top.y += this.height;
      this.fx.puffSteam(top, 1, 0.1, 1.4, 0.3);
    }
  }
}
