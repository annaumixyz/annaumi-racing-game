// All sound in Ember Apex GP is synthesised WebAudio — no audio files.
// An engine hum that follows speed, tyre squeal while sliding, countdown
// beeps and a finish fanfare. Audio is created on the first user gesture
// and any failure must never break the game.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.skidGain = null;
    this.skidSource = null;
  }

  // Call from a user gesture (keydown). Safe to call repeatedly.
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      // Engine: sawtooth through a lowpass, pitch and volume follow speed.
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 60;
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 420;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc
        .connect(this.engineFilter)
        .connect(this.engineGain)
        .connect(this.ctx.destination);
      this.engineOsc.start();
      // Skid: looped white noise through a bandpass.
      const len = this.ctx.sampleRate;
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.skidSource = this.ctx.createBufferSource();
      this.skidSource.buffer = buffer;
      this.skidSource.loop = true;
      const band = this.ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 900;
      band.Q.value = 1.2;
      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;
      this.skidSource.connect(band).connect(this.skidGain).connect(this.ctx.destination);
      this.skidSource.start();
    } catch {
      this.ctx = null;
    }
  }

  // Called every physics step with the player's state.
  updateEngine(speedRatio, drifting) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      this.engineOsc.frequency.setTargetAtTime(60 + speedRatio * 190, t, 0.08);
      this.engineGain.gain.setTargetAtTime(0.02 + speedRatio * 0.05, t, 0.08);
      this.engineFilter.frequency.setTargetAtTime(380 + speedRatio * 900, t, 0.08);
      this.skidGain.gain.setTargetAtTime(drifting ? 0.05 : 0, t, 0.05);
    } catch {
      // Sound never breaks the game.
    }
  }

  beep(freq, seconds = 0.16) {
    if (!this.ctx || this.muted) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.14, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + seconds);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + seconds);
    } catch {
      // Sound never breaks the game.
    }
  }

  fanfare() {
    if (!this.ctx || this.muted) return;
    [523, 659, 784].forEach((freq, i) => {
      window.setTimeout(() => this.beep(freq, 0.28), i * 170);
    });
  }

  setMuted(muted) {
    this.muted = muted;
    if (!this.ctx) return;
    try {
      if (muted) {
        this.engineGain.gain.value = 0;
        this.skidGain.gain.value = 0;
      }
    } catch {
      // Sound never breaks the game.
    }
  }
}
