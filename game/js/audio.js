"use strict";
/* 音效层：WebAudio 全合成（无外部音频文件，离线可用）。
   滑行/扫冰为循环噪声（音量随速度），碰撞为短促敲击，得分/胜负为小旋律。
   浏览器自动播放策略：首次用户手势时才创建 AudioContext。 */
const Sound = {
  ctx: null, master: null, muted: false,
  slideGain: null, slideFilter: null, sweepGain: null,
  init() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
    // 循环噪声源 -> 滑行声（低通）与扫冰声（带通刷毛感）
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { // 粉红ish噪声，更像冰面摩擦
      const w = Math.random() * 2 - 1;
      last = (last + 0.03 * w) / 1.03;
      d[i] = last * 3.2;
    }
    const mk = (type, freq, q) => {
      const src = this.ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = this.ctx.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(this.master); src.start();
      return { gain: g, filter: f };
    };
    const slide = mk("lowpass", 520, 0.6);
    this.slideGain = slide.gain; this.slideFilter = slide.filter;
    const sweep = mk("bandpass", 2600, 0.9);
    this.sweepGain = sweep.gain;
  },
  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.9;
  },
  /* 每帧调用：speed=最快冰壶速度，sweeping=是否扫冰 */
  update(speed, sweeping) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const slideVol = Math.min(0.16, speed / 2600);
    this.slideGain.gain.setTargetAtTime(slideVol, t, 0.06);
    this.slideFilter.frequency.setTargetAtTime(360 + speed * 1.1, t, 0.08);
    this.sweepGain.gain.setTargetAtTime(sweeping && speed > 30 ? 0.11 : 0, t, 0.05);
  },
  tone(freq, dur, type, vol, delay, slideTo) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type || "sine"; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol || 0.15, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  },
  noiseBurst(dur, freq, vol) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    const len = Math.max(1, this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq; f.Q.value = 1.1;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t0);
  },
  throwStone() { this.noiseBurst(0.28, 900, 0.10); this.tone(180, 0.18, "sine", 0.05, 0, 90); },
  collide(strength) { // strength 0..1
    const v = Math.min(1, strength);
    if (v < 0.04) return;
    this.noiseBurst(0.07, 2100 + v * 900, 0.05 + v * 0.20);
    this.tone(620 + v * 380, 0.09, "triangle", 0.03 + v * 0.09);
  },
  score(good) {
    const notes = good ? [523, 659, 784, 1047] : [392, 330, 262];
    notes.forEach((n, i) => this.tone(n, 0.32, "triangle", 0.14, i * 0.11));
  },
  win() { [523, 659, 784, 1047, 784, 1047].forEach((n, i) => this.tone(n, 0.4, "triangle", 0.15, i * 0.14)); },
  click() { this.tone(740, 0.06, "sine", 0.06); },
};
