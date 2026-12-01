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
    this.hud.cinematic(true);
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
    this.hud.cinematic(false);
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

export function buildIntro(robot, weapon, player) {
  const robotPos = robot.group.position;
  const head = () => [robotPos.x, robotPos.y + 1.15, robotPos.z];

  return [
    {
      dur: 4.5,
      cam: [30, 20, 34],
      look: [0, 5, 0],
      onStart: () => { weapon.root.visible = false; },
    },
    {
      dur: 4.5,
      cam: [9.5, 2.4, 11],
      look: head(),
      dialog: {
        text: "Ah, vous voilà réveillé ! Vous vous êtes endormi pendant votre garde. Encore. La Reine va nous retanner le cuivre.",
        voice: () => robot.speak("Ah, vous voilà réveillé ! Vous vous êtes endormi pendant votre garde. Encore.", 4.4),
      },
    },
    {
      dur: 6,
      cam: [6.4, 1.5, 8.2],
      look: head(),
      dialog: {
        text: "Moi, c'est Cliquot, robot de compagnie, modèle 7-B « Jaune Occasion ». Fonction principale : l'assistance. Fonction secondaire : commenter vos échecs avec une précision chirurgicale.",
        voice: () => robot.doEmote('bow'),
      },
    },
    {
      dur: 6,
      cam: [2.2, 1.7, 10.5],
      look: head(),
      dialog: {
        text: "Bonne nouvelle : les automates de la Compagnie arrivent sur la place. Mauvaise nouvelle : ils ne viennent pas pour le thé.",
        voice: () => robot.doEmote('hop'),
      },
    },
    {
      dur: 5,
      cam: [7.8, 0.7, 7.2],
      look: head(),
      dialog: {
        text: "Votre AetherMark III est chargé. Enfin… chargé de poudre et d'optimisme. Visez l'œil rouge, tirez, répétez. Vous connaissez la chanson.",
        voice: () => robot.doEmote('spin'),
      },
      onUpdate: (k) => { robot.group.rotation.y = k * Math.PI * 2; },
    },
    {
      dur: 3.2,
      cam: [0, 1.75, 14],
      look: [robotPos.x, robotPos.y + 1.0, robotPos.z],
      shake: 0.12,
      onStart: () => { robot.group.rotation.set(0, 0, 0); },
      dialog: {
        text: "Et si on remettait de la pression ? Essayez : ZQSD pour bouger, clic pour démonter, R pour recharger. F pour m'écouter — c'est fortement conseillé par moi.",
        voice: () => robot.speak("Et si on remettait de la pression ?", 3),
      },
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
      cam: [0, 1.75, 14],
      look: [rp.x, 1.1, rp.z],
      shake: 0.1,
      onStart: () => { robot.group.rotation.set(0, 0, 0); },
    },
  ];
}
