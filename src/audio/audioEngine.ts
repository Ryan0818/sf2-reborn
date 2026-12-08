import { PlayerSettings } from '../types';

class AudioEngine {
  public ctx: AudioContext | null = null;
  public masterCompressor: DynamicsCompressorNode | null = null;
  public bgmGain: GainNode | null = null;
  public sfxGain: GainNode | null = null;
  public whiteNoiseBuffer: AudioBuffer | null = null;
  public pinkNoiseBuffer: AudioBuffer | null = null;

  private bgmVolume = 0.45;
  private bgmMuted = false;
  private sfxVolume = 0.78;
  private sfxMuted = false;

  public unlock(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();

      this.masterCompressor = this.ctx.createDynamicsCompressor();
      this.masterCompressor.threshold.value = -10;
      this.masterCompressor.knee.value = 18;
      this.masterCompressor.ratio.value = 6;
      this.masterCompressor.attack.value = 0.003;
      this.masterCompressor.release.value = 0.16;
      this.masterCompressor.connect(this.ctx.destination);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.bgmMuted ? 0 : this.bgmVolume * 0.65;
      this.bgmGain.connect(this.masterCompressor);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxMuted ? 0 : this.sfxVolume * 0.9;
      this.sfxGain.connect(this.masterCompressor);

      this.buildNoiseBuffers();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private buildNoiseBuffers(): void {
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;
    const len = sr * 2;
    const white = this.ctx.createBuffer(1, len, sr);
    const wd = white.getChannelData(0);
    for (let i = 0; i < len; i++) {
      wd[i] = Math.random() * 2 - 1;
    }
    this.whiteNoiseBuffer = white;

    const pink = this.ctx.createBuffer(1, len, sr);
    const pd = pink.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      pd[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    this.pinkNoiseBuffer = pink;
  }

  public applySettings(s: PlayerSettings): void {
    this.bgmVolume = s.bgmVolume;
    this.bgmMuted = s.bgmMuted;
    this.sfxVolume = s.sfxVolume;
    this.sfxMuted = s.sfxMuted;
    if (this.ctx && this.bgmGain && this.sfxGain) {
      const now = this.ctx.currentTime;
      this.bgmGain.gain.setTargetAtTime(this.bgmMuted ? 0 : this.bgmVolume * 0.65, now, 0.04);
      this.sfxGain.gain.setTargetAtTime(this.sfxMuted ? 0 : this.sfxVolume * 0.9, now, 0.04);
    }
  }
}

export const audioEngine = new AudioEngine();
