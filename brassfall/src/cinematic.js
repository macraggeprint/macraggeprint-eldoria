import * as THREE from 'three';

const ease = (k) => k * k * (3 - 2 * k);

export class CinematicRunner {
  constructor({ camera, hud, dom }) {
    this.camera = camera;
    this.hud = hud;
    this.dom = dom;
    this.active = false;
    this.steps = [];
    this.stepIndex = 0;
    this.stepT = 0;
    this.fromPos = new THREE.Vector3();
    this.fromLook = new THREE.Vector3();
    this.lookCur = new THREE.Vector3();
    this.onDone = null;
    this.skipRequested = false;
    this._onKey = (e) => {
      if (this.active && (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Escape')) this.skipRequested = true;
    };
    this._onClick = () => { if (this.active) this.skipRequested = true; };
    document.addEventListener('keydown', this._onKey);
    document.addEventListener('mousedown', this._onClick);
  }

  play(steps, onDone) {
    this.steps = steps;
    this.onDone = onDone;
    this.stepIndex = -1;
    this.active = true;
    this.skipRequested = false;
    this._advance();
  }

  _advance() {
    this.stepIndex++;
    if (this.stepIndex >= this.steps.length) {
      this._finish();
      return;
    }
    const step = this.steps[this.stepIndex];
    this.stepT = 0;
    if (step.onStart) step.onStart();
    if (step.dialog) {
      const d = step.dialog;
      if (d.voice) d.voice();
      else this.hud.subtitle(d.name || 'CLIQUOT — unité d\'assistance', d.text, Math.max(2.5, step.dur * 0.92));
    }
  }

  _finish() {
    this.active = false;
    this.hud.cinematic();
    this.hud.subtitle('', '', 0.01);
    const cb = this.onDone;
    this.onDone = null;
    if (cb) cb();
  }

  stop() {
    if (this.active) this._finish();
  }

  update(dt) {
    if (!this.active) return;
    if (this.skipRequested) {
      this.skipRequested = false;
      this._finish();
      return;
    }
    const step = this.steps[this.stepIndex];
    if (!step) { this._finish(); return; }
    this.stepT += dt;
    const k = Math.min(1, this.stepT / step.dur);
    const e = step.ease ? step.ease(k) : ease(k);

    const toPos = new THREE.Vector3(...step.cam);
    const toLook = new THREE.Vector3(...step.look);
    if (this.stepIndex === 0) this.fromPos.copy(toPos);
    const pos = new THREE.Vector3().lerpVectors(this.fromPos, toPos, e);
    this.lookCur.lerpVectors(this.fromLook, toLook, e);

    if (step.shake) {
      const s = step.shake * (1 - k);
      pos.x += (Math.random() - 0.5) * s;
      pos.y += (Math.random() - 0.5) * s;
    }

    this.camera.position.copy(pos);
    this.camera.lookAt(this.lookCur);

    if (step.onUpdate) step.onUpdate(k);

    if (k >= 1) {
      this.fromPos.copy(toPos);
      this.fromLook.copy(toLook);
      this._advance();
    }
  }
}

export function buildCrashIntro(ctx) {
  const { weapon, ship, camera, fx, sfx } = ctx;
  const shipPos = () => ship.group.position;

  return [
    {
      dur: 5,
      cam: [-18, 26, 30],
      look: [0, 24, 20],
      onStart: () => {
        weapon.root.visible = false;
        ship.flyIn();
      },
      dialog: {
        name: 'CLIQUOT — panier arrière',
        text: "Approche finale du quartier des Tanneurs. Le capitaine pilote. Je répète : LE capitaine pilote. Moi, je n'ai que deux mains et beaucoup d'opinions.",
      },
      onUpdate: () => { camera.lookAt(shipPos()); },
    },
    {
      dur: 4.2,
      cam: [-6, 27, 26],
      look: [8, 25, 6],
      shake: 0.1,
      onStart: () => { ship.beginFall(); sfx.clank(0.5); },
      dialog: {
        name: 'CLIQUOT — panier arrière',
        text: "Ce cliquetis n'est pas censé exister. Les cliquetis qui n'existent pas sont les pires. Deuxième constat : nous perdons de l'altitude. Beaucoup.",
      },
      onUpdate: () => {
        camera.lookAt(shipPos());
        fx.puffSmoke(shipPos().clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 0.5, 0)), 0.8);
      },
    },
    {
      dur: 2.6,
      cam: [2, 22, 8],
      look: [10, 12, -6],
      shake: 0.18,
      dialog: {
        name: 'CLIQUOT — panier arrière',
        text: "Hypothèse A : on atterrit en douceur. Hypothèse B : vous connaissez déjà la suite.",
      },
      onUpdate: () => { camera.lookAt(shipPos()); },
    },
    {
      dur: 1.6,
      cam: [6, 3.2, -2],
      look: [14, 2, -10],
      shake: 0.6,
      ease: (k) => k * k,
      onStart: () => { ship.impact(); },
    },
    {
      dur: 1.2,
      cam: [8, 1.6, -4],
      look: [16, 1.5, -12],
      shake: 0.35,
      onUpdate: (k) => { if (k < 0.4) fx.puffSmoke(shipPos().clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, 1, (Math.random() - 0.5) * 6)), 1.4); },
    },
    {
      dur: 5,
      cam: [12.5, 1.7, -6],
      look: [16.5, 1.6, -12],
      shake: 0.08,
      dialog: {
        name: 'CLIQUOT — unité d\u2019assistance',
        text: "…Nous sommes officiellement « posés ». Le terme technique est « écrasés ». Bonne nouvelle : vous êtes vivant. Vous remercierez le matelas de lessive.",
      },
    },
  ];
}

export function buildVictory(ctx) {
  const { robot, ship, camera, player } = ctx;
  const sp = ship.group.position;

  return [
    {
      dur: 4.5,
      cam: [sp.x + 6, 2.2, sp.z + 8],
      look: [sp.x, 2, sp.z],
      onStart: () => {
        ship.rise();
        robot.speak("Auto-test du ballon : concluant. Décollage approuvé par moi-même. Je suis très exigeant.", 4.2);
        robot.doEmote('hop');
      },
      onUpdate: () => { camera.lookAt(sp.x, Math.max(2, sp.y), sp.z); },
    },
    {
      dur: 5.5,
      cam: [sp.x - 9, 6, sp.z + 16],
      look: [sp.x, 12, sp.z],
      dialog: {
        name: 'CLIQUOT — unité d\u2019assistance',
        text: "Et n'oubliez pas de ramener le panier. Moi, je suis dedans. J'habite là. Ce n'est pas une métaphore.",
      },
      onUpdate: () => { camera.lookAt(sp.x, Math.max(4, sp.y + 2), sp.z); },
    },
    {
      dur: 2.4,
      cam: [player.pos.x, 1.75, player.pos.z],
      look: [player.pos.x - Math.sin(player.yaw) * 4, 1.4, player.pos.z - Math.cos(player.yaw) * 4],
      shake: 0.08,
      onStart: () => { robot.group.rotation.set(0, 0, 0); },
    },
  ];
}

export function buildMidCinematic(robot, player) {
  const rp = robot.group.position;
  return [
    {
      dur: 5,
      cam: [rp.x + 5.5, 2.6, rp.z + 4.5],
      look: [rp.x, 1.1, rp.z],
      dialog: {
        text: "Impressionnant ! J'ai noté « réussite inattendue » dans mon journal de bord. La page est déjà pleine de « réussite inattendue ».",
        voice: () => { robot.speak("Impressionnant ! J'ai noté « réussite inattendue » dans mon journal de bord. La page est déjà pleine.", 4.8); robot.doEmote('hop'); },
      },
    },
    {
      dur: 6,
      cam: [rp.x - 4.5, 1.8, rp.z + 5.5],
      look: [rp.x, 1.1, rp.z],
      dialog: {
        text: "J'ai récupéré ça sur un automate démonté : un Modificateur de Fierté. +25 % de carcasse et deux cartouches en plus. Ne me demandez pas le rapport. C'est de la physique de reine.",
        voice: () => { robot.speak("J'ai récupéré ça sur un automate démonté : un Modificateur de Fierté. +25 % de carcasse et deux cartouches en plus.", 5.4); robot.doEmote('spin'); },
      },
    },
    {
      dur: 2.6,
      cam: [player.pos.x, 1.75, player.pos.z],
      look: [rp.x, 1.1, rp.z],
      shake: 0.1,
      onStart: () => { robot.group.rotation.set(0, 0, 0); },
    },
  ];
}
