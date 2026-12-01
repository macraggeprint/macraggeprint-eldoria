// Sons : échantillons réels (Freesound, CC0) + repli synthèse WebAudio.
export class SFX {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.noise = null;
    this.ambient = null;
    this.samples = {};
  }

  async loadSamples(map) {
    if (!this.ensure()) return;
    for (const [key, url] of Object.entries(map)) {
      if (this.samples[key]) continue;
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const buf = await res.arrayBuffer();
        this.samples[key] = await this.ctx.decodeAudioData(buf);
      } catch (e) { /* repli synthèse */ }
    }
    if (this.samples.wind && this.ambient && !this.ambient.wind) {
      try { this.ambient.src.stop(); } catch (e) {}
      this.startAmbient();
    }
  }

  playSample(key, { gain = 1, rate = 1, offset = 0, dur = null, delay = 0, loop = false } = {}) {
    const s = this.samples[key];
    if (!s || !this.ensure()) return false;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = s;
    src.playbackRate.value = rate;
    src.loop = loop;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(this.master);
    const off = Math.min(offset, Math.max(0, s.duration - 0.05));
    if (dur) {
      const end = t0 + dur;
      g.gain.setValueAtTime(gain, Math.max(t0, end - 0.08));
      g.gain.linearRampToValueAtTime(0.0001, end);
      src.start(t0, off, dur);
    } else {
      src.start(t0, off);
    }
    return true;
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
    if (this.playSample('shot', { gain: 0.85, rate: 0.94 + Math.random() * 0.12 })) return;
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
    if (this.playSample('reload', { gain: 0.8 })) return;
    const clicks = [[0, 2100], [0.28, 1500], [0.62, 2600], [0.95, 1800]];
    for (const [d, f] of clicks) {
      this.playTone({ freq: f, endFreq: f * 0.6, dur: 0.05, type: 'square', peak: 0.1, delay: d });
      this.playNoise({ dur: 0.06, freq: 3400, peak: 0.09, type: 'highpass', delay: d });
    }
    this.playNoise({ dur: 0.7, freq: 1600, sweepTo: 5000, peak: 0.12, type: 'bandpass', q: 1.2, delay: 1.05 });
  }

  steamPuff() {
    const s = this.samples.steam;
    if (s && this.playSample('steam', { gain: 0.42, rate: 0.9 + Math.random() * 0.3, dur: Math.min(1.6, s.duration) })) return;
    this.playNoise({ dur: 0.55, type: 'bandpass', freq: 5200, q: 0.7, peak: 0.22, sweepTo: 1400 });
  }

  explosion() {
    if (this.playSample('boom', { gain: 1.05, rate: 0.9 + Math.random() * 0.2 })) return;
    this.playNoise({ dur: 0.7, type: 'lowpass', freq: 3200, sweepTo: 90, peak: 0.7 });
    this.playTone({ freq: 170, endFreq: 32, dur: 0.55, type: 'triangle', peak: 0.5 });
    this.playNoise({ dur: 1.1, type: 'bandpass', freq: 500, q: 1.4, peak: 0.2, delay: 0.08 });
  }

  clank(pitch = 1) {
    if (this.playSample('clank', { gain: 0.75, rate: pitch * (0.9 + Math.random() * 0.2) })) return;
    this.playTone({ freq: 720 * pitch, endFreq: 240 * pitch, dur: 0.14, type: 'square', peak: 0.1 });
    this.playNoise({ dur: 0.12, freq: 2600, peak: 0.12, type: 'bandpass', q: 3 });
  }

  gearTick() {
    const s = this.samples.gear;
    if (s && this.playSample('gear', { gain: 0.2, rate: 0.9 + Math.random() * 0.4, offset: Math.random() * Math.max(0, s.duration - 0.4), dur: 0.14 })) return;
    this.playTone({ freq: 1100 + Math.random() * 500, endFreq: 500, dur: 0.05, type: 'square', peak: 0.045 });
  }

  hit() {
    if (this.playSample('clank', { gain: 0.4, rate: 1.3 + Math.random() * 0.4, dur: 0.22 })) return;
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
    const s = this.samples.step;
    if (s && this.playSample('step', { gain: 0.5, rate: 0.92 + Math.random() * 0.18, offset: Math.random() * Math.max(0, s.duration - 0.5), dur: 0.26 })) return;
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
    if (this.playSample('pickup', { gain: 0.5, dur: 2.4 })) return;
    const notes = [392, 523, 659, 784];
    notes.forEach((f, i) => this.playTone({ freq: f, dur: 0.16, type: 'square', peak: 0.09, delay: i * 0.11 }));
    this.playNoise({ dur: 0.8, freq: 4000, sweepTo: 900, peak: 0.12, type: 'bandpass', delay: 0.45 });
  }

  startAmbient() {
    const t0 = this.ctx.currentTime;
    const wind = this.samples ? this.samples.wind : null;
    if (wind) {
      const src = this.ctx.createBufferSource();
      src.buffer = wind;
      src.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 900;
      const g = this.ctx.createGain();
      g.gain.value = 0.14;
      src.connect(f).connect(g).connect(this.master);
      src.start(t0);
      this.ambient = { src, g, wind: true };
      return;
    }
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
