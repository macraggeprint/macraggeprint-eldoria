// Sons générés en temps réel via WebAudio — aucun fichier audio requis.
export class SFX {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.noise = null;
    this.ambient = null;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 1.5;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.startAmbient();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.55;
    return this.muted;
  }

  env(node, t0, peak, decay, attack = 0.002) {
    const g = node.gain;
    g.setValueAtTime(0.0001, t0);
    g.linearRampToValueAtTime(peak, t0 + attack);
    g.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  }

  playNoise({ dur = 0.3, type = 'lowpass', freq = 1200, q = 1, peak = 0.5, sweepTo = null, delay = 0 }) {
    if (!this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
    const g = this.ctx.createGain();
    this.env(g, t0, peak, dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0); src.stop(t0 + dur + 0.05);
  }

  playTone({ freq = 440, endFreq = null, dur = 0.2, type = 'square', peak = 0.15, delay = 0 }) {
    if (!this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
    const g = this.ctx.createGain();
    this.env(g, t0, peak, dur);
    o.connect(g).connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  shot() {
    this.playNoise({ dur: 0.22, type: 'lowpass', freq: 4200, sweepTo: 300, peak: 0.65 });
    this.playNoise({ dur: 0.5, type: 'bandpass', freq: 900, q: 2.5, peak: 0.18, delay: 0.02 });
    this.playTone({ freq: 130, endFreq: 40, dur: 0.18, type: 'triangle', peak: 0.5 });
    this.playTone({ freq: 2400, endFreq: 900, dur: 0.05, type: 'square', peak: 0.06 });
  }

  dryFire() {
    this.playTone({ freq: 1600, endFreq: 900, dur: 0.04, type: 'square', peak: 0.08 });
    this.playNoise({ dur: 0.05, freq: 3000, peak: 0.1, type: 'highpass' });
  }

  reloadSeq() {
    const clicks = [[0, 2100], [0.28, 1500], [0.62, 2600], [0.95, 1800]];
    for (const [d, f] of clicks) {
      this.playTone({ freq: f, endFreq: f * 0.6, dur: 0.05, type: 'square', peak: 0.1, delay: d });
      this.playNoise({ dur: 0.06, freq: 3400, peak: 0.09, type: 'highpass', delay: d });
    }
    this.playNoise({ dur: 0.7, freq: 1600, sweepTo: 5000, peak: 0.12, type: 'bandpass', q: 1.2, delay: 1.05 });
  }

  steamPuff() {
    this.playNoise({ dur: 0.55, type: 'bandpass', freq: 5200, q: 0.7, peak: 0.22, sweepTo: 1400 });
  }

  explosion() {
    this.playNoise({ dur: 0.7, type: 'lowpass', freq: 3200, sweepTo: 90, peak: 0.7 });
    this.playTone({ freq: 170, endFreq: 32, dur: 0.55, type: 'triangle', peak: 0.5 });
    this.playNoise({ dur: 1.1, type: 'bandpass', freq: 500, q: 1.4, peak: 0.2, delay: 0.08 });
  }

  clank(pitch = 1) {
    this.playTone({ freq: 720 * pitch, endFreq: 240 * pitch, dur: 0.14, type: 'square', peak: 0.1 });
    this.playNoise({ dur: 0.12, freq: 2600, peak: 0.12, type: 'bandpass', q: 3 });
  }

  gearTick() {
    this.playTone({ freq: 1100 + Math.random() * 500, endFreq: 500, dur: 0.05, type: 'square', peak: 0.045 });
  }

  hit() {
    this.playTone({ freq: 2600, endFreq: 1200, dur: 0.06, type: 'square', peak: 0.12 });
  }

  hurt() {
    this.playTone({ freq: 240, endFreq: 90, dur: 0.25, type: 'sawtooth', peak: 0.28 });
    this.playNoise({ dur: 0.18, freq: 800, peak: 0.2, type: 'lowpass' });
  }

  rivetFire() {
    this.playTone({ freq: 950, endFreq: 350, dur: 0.12, type: 'square', peak: 0.1 });
  }

  step() {
    this.playNoise({ dur: 0.07, freq: 320 + Math.random() * 160, peak: 0.11, type: 'lowpass' });
  }

  jump() {
    this.playNoise({ dur: 0.1, freq: 700, peak: 0.08, type: 'lowpass' });
  }

  beepMelody(base = 520, n = 5, dur = 0.09) {
    for (let i = 0; i < n; i++) {
      const f = base * (1 + Math.random() * 0.7) * (Math.random() < 0.25 ? 0.5 : 1);
      this.playTone({ freq: f, endFreq: f * 1.25, dur, type: 'square', peak: 0.055, delay: i * (dur + 0.05) });
    }
  }

  upgrade() {
    const notes = [392, 523, 659, 784];
    notes.forEach((f, i) => this.playTone({ freq: f, dur: 0.16, type: 'square', peak: 0.09, delay: i * 0.11 }));
    this.playNoise({ dur: 0.8, freq: 4000, sweepTo: 900, peak: 0.12, type: 'bandpass', delay: 0.45 });
  }

  startAmbient() {
    const t0 = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 190; f.Q.value = 0.6;
    const g = this.ctx.createGain();
    g.gain.value = 0.045;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.02;
    lfo.connect(lfoGain).connect(g.gain);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0); lfo.start(t0);
    this.ambient = { src, g };
  }
}
