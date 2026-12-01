export class HUD {
  constructor() {
    this.root = document.getElementById('hud');
    this.hpFill = document.getElementById('hpFill');
    this.ammoPips = document.getElementById('ammoPips');
    this.reloadHint = document.getElementById('reloadHint');
    this.scoreVal = document.getElementById('scoreVal');
    this.waveVal = document.getElementById('waveVal');
    this.killVal = document.getElementById('killVal');
    this.crosshair = document.getElementById('crosshair');
    this.hitmarker = document.getElementById('hitmarker');
    this.subtitleWrap = document.getElementById('subtitleWrap');
    this.subtitleName = document.getElementById('subtitleName');
    this.subtitleText = document.getElementById('subtitleText');
    this.objective = document.getElementById('objective');
    this.damageFlash = document.getElementById('damageFlash');
    this.healFlash = document.getElementById('healFlash');
    this.interactHint = document.getElementById('interactHint');
    this.crossScale = 1;
    this.subtitleTimer = null;
    this.hmTimer = null;
    this.lastPips = -1;
  }

  show() { this.root.classList.add('visible'); }
  hide() { this.root.classList.remove('visible'); }

  setHp(hp, max) {
    const p = Math.max(0, Math.min(1, hp / max));
    this.hpFill.style.width = (p * 100).toFixed(1) + '%';
  }

  setAmmo(ammo, mag, reloading) {
    if (this.lastPips !== mag) {
      this.lastPips = mag;
      this.ammoPips.innerHTML = '';
      for (let i = 0; i < mag; i++) {
        const p = document.createElement('div');
        p.className = 'pip';
        this.ammoPips.appendChild(p);
      }
    }
    const pips = this.ammoPips.children;
    for (let i = 0; i < pips.length; i++) {
      const loaded = i < ammo;
      pips[i].className = 'pip ' + (loaded ? 'full' : 'empty ' + (reloading ? '' : 'spent'));
    }
    this.reloadHint.textContent = (!reloading && ammo === 0) ? '— R pour recharger —' : '';
  }

  setStats(score, wave, kills) {
    this.scoreVal.textContent = score;
    this.waveVal.textContent = wave;
    this.killVal.textContent = kills;
  }

  expandCrosshair() {
    this.crosshair.style.transform = 'translate(-50%,-50%) scale(1.5)';
    clearTimeout(this._chT);
    this._chT = setTimeout(() => { this.crosshair.style.transform = 'translate(-50%,-50%) scale(1)'; }, 70);
  }

  showHitmarker() {
    this.hitmarker.classList.add('show');
    clearTimeout(this.hmTimer);
    this.hmTimer = setTimeout(() => this.hitmarker.classList.remove('show'), 120);
  }

  subtitle(name, text, dur = 4) {
    this.subtitleName.textContent = name;
    this.subtitleText.textContent = text;
    this.subtitleWrap.classList.add('visible');
    clearTimeout(this.subtitleTimer);
    this.subtitleTimer = setTimeout(() => this.subtitleWrap.classList.remove('visible'), dur * 1000);
  }

  flashDamage() {
    this.damageFlash.classList.add('hit');
    setTimeout(() => this.damageFlash.classList.remove('hit'), 120);
  }

  flashHeal() {
    this.healFlash.classList.add('hit');
    setTimeout(() => this.healFlash.classList.remove('hit'), 250);
  }

  hint(html) {
    if (html) {
      this.interactHint.innerHTML = html;
      this.interactHint.classList.add('visible');
    } else {
      this.interactHint.classList.remove('visible');
    }
  }

  setObjective(html) {
    if (html) {
      this.objective.innerHTML = html;
      this.objective.classList.add('visible');
    } else {
      this.objective.classList.remove('visible');
    }
  }

  cinematic() {
    document.body.classList.remove('cinematic');
  }
}
