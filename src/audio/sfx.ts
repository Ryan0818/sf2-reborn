import { audioEngine } from './audioEngine';
import { getWeaponDef } from '../data/weapons';
import { getSkinDef } from '../data/skins';
import { SkinId, WeaponId } from '../types';

class SfxController {
  private voiceEnabled = true;

  public setVoiceEnabled(v: boolean): void {
    this.voiceEnabled = v;
  }

  private ready(): { ctx: AudioContext; out: GainNode } | null {
    const ctx = audioEngine.unlock();
    if (!ctx || !audioEngine.sfxGain) return null;
    return { ctx, out: audioEngine.sfxGain };
  }

  public playWeaponFire(weaponId: WeaponId, skinId: SkinId, distance = 0): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const w = getWeaponDef(weaponId);
    const s = getSkinDef(skinId);
    const atten = Math.max(0.06, 1 / (1 + distance * 0.045));
    const now = ctx.currentTime;

    // Silenced variant for skins equipped with silencer (rifles/pistols)
    if (s.hasSilencer && (w.category === 'rifle' || w.category === 'pistol')) {
      this.playSilencedShot(ctx, out, now, atten, w.soundProfile === 'ak' ? 0.9 : 1.15);
      return;
    }

    switch (w.soundProfile) {
      case 'm4':
      case 'g36':
      case 'famas':
      case 'sig': {
        const pitch = w.soundProfile === 'famas' ? 1.25 : w.soundProfile === 'sig' ? 0.94 : 1.05;
        this.noiseBurst(ctx, out, now, 0.095, 1900 * pitch, 0.7, 0.45 * atten, 'bandpass');
        this.toneDrop(ctx, out, now, 230 * pitch, 58, 0.085, 0.48 * atten, 'triangle');
        this.noiseBurst(ctx, out, now, 0.025, 4200, 1.0, 0.3 * atten, 'highpass');
        break;
      }
      case 'ak': {
        // Deep heavy 7.62 punch
        this.noiseBurst(ctx, out, now, 0.14, 1100, 0.65, 0.55 * atten, 'lowpass');
        this.toneDrop(ctx, out, now, 165, 42, 0.13, 0.62 * atten, 'sawtooth');
        this.noiseBurst(ctx, out, now, 0.04, 2800, 0.8, 0.32 * atten, 'bandpass');
        break;
      }
      case 'cz700': {
        // Crisp razor-sharp sniper crack + reverb tail + delayed bolt pull
        this.noiseBurst(ctx, out, now, 0.24, 1550, 0.55, 0.72 * atten, 'bandpass');
        this.noiseBurst(ctx, out, now, 0.05, 3800, 0.7, 0.5 * atten, 'highpass');
        this.toneDrop(ctx, out, now, 260, 48, 0.18, 0.72 * atten, 'sawtooth');
        if (distance < 5) {
          setTimeout(() => this.playBoltCycle(false), 320);
        }
        break;
      }
      case 'm200': {
        // Thunderous heavy anti-materiel sniper cannon!
        this.noiseBurst(ctx, out, now, 0.38, 880, 0.5, 0.82 * atten, 'lowpass');
        this.noiseBurst(ctx, out, now, 0.08, 3200, 0.7, 0.55 * atten, 'highpass');
        this.toneDrop(ctx, out, now, 170, 28, 0.3, 0.85 * atten, 'sawtooth');
        if (distance < 5) {
          setTimeout(() => this.playBoltCycle(true), 380);
        }
        break;
      }
      case 'deagle': {
        this.noiseBurst(ctx, out, now, 0.16, 1300, 0.6, 0.58 * atten, 'bandpass');
        this.toneDrop(ctx, out, now, 210, 48, 0.14, 0.62 * atten, 'triangle');
        break;
      }
      case 'pistol': {
        this.noiseBurst(ctx, out, now, 0.08, 2200, 0.85, 0.38 * atten, 'bandpass');
        this.toneDrop(ctx, out, now, 290, 78, 0.07, 0.38 * atten, 'triangle');
        break;
      }
      case 'shotgun': {
        this.noiseBurst(ctx, out, now, 0.26, 950, 0.5, 0.82 * atten, 'lowpass');
        this.noiseBurst(ctx, out, now, 0.09, 2600, 0.6, 0.5 * atten, 'bandpass');
        this.toneDrop(ctx, out, now, 145, 34, 0.22, 0.82 * atten, 'sawtooth');
        break;
      }
      case 'crossbow': {
        // Taut string twang + wind swoosh
        this.toneDrop(ctx, out, now, 340, 125, 0.14, 0.36 * atten, 'triangle');
        this.noiseBurst(ctx, out, now, 0.16, 3600, 1.4, 0.26 * atten, 'bandpass');
        break;
      }
      case 'knife':
      case 'kukri': {
        const deep = w.soundProfile === 'kukri' ? 0.75 : 1.0;
        this.noiseBurst(ctx, out, now, 0.14, 2400 * deep, 1.8, 0.32 * atten, 'bandpass');
        this.toneDrop(ctx, out, now, 520 * deep, 160 * deep, 0.11, 0.18 * atten, 'sine');
        break;
      }
      case 'throw':
      case 'grenade': {
        this.noiseBurst(ctx, out, now, 0.13, 1800, 1.3, 0.28 * atten, 'bandpass');
        this.toneDrop(ctx, out, now, 420, 190, 0.1, 0.16 * atten, 'sine');
        break;
      }
    }
  }

  private playSilencedShot(
    ctx: AudioContext,
    out: GainNode,
    now: number,
    atten: number,
    pitch: number
  ): void {
    // Classic SF2 suppressed "pff-thwip"
    this.noiseBurst(ctx, out, now, 0.065, 1250 * pitch, 1.6, 0.3 * atten, 'bandpass');
    this.toneDrop(ctx, out, now, 280 * pitch, 95, 0.055, 0.26 * atten, 'sine');
    // Subtle crisp bolt click
    this.toneDrop(ctx, out, now + 0.025, 2900, 1400, 0.02, 0.1 * atten, 'square');
  }

  public playBoltCycle(heavy = false): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const p = heavy ? 0.8 : 1.05;
    // Metallic pull back -> push forward lock
    this.toneDrop(ctx, out, now, 2200 * p, 1400 * p, 0.05, 0.18, 'triangle');
    this.noiseBurst(ctx, out, now + 0.01, 0.07, 3600 * p, 2.2, 0.16, 'bandpass');
    this.toneDrop(ctx, out, now + 0.18, 1700 * p, 2500 * p, 0.055, 0.2, 'triangle');
    this.noiseBurst(ctx, out, now + 0.19, 0.06, 4100 * p, 2.4, 0.18, 'bandpass');
  }

  public playHeadshot(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    // Helmet shatter crunch + iconic SF2 metallic "DING!"
    this.noiseBurst(ctx, out, now, 0.08, 3200, 1.1, 0.42, 'bandpass');
    this.toneDrop(ctx, out, now, 2450, 2380, 0.26, 0.38, 'sine');
    this.toneDrop(ctx, out, now + 0.01, 3920, 3840, 0.22, 0.24, 'triangle');
  }

  public playHitmarker(isKill = false): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    this.toneDrop(ctx, out, now, isKill ? 1750 : 1350, 700, 0.045, isKill ? 0.35 : 0.22, 'triangle');
    if (isKill) {
      this.toneDrop(ctx, out, now + 0.055, 2200, 1800, 0.08, 0.26, 'sine');
    }
  }

  public playGlassCrack(stage: 1 | 2, distance = 0): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const atten = Math.max(0.1, 1 / (1 + distance * 0.05));
    const base = stage === 2 ? 4200 : 3200;
    this.noiseBurst(ctx, out, now, 0.085, base, 2.2, 0.38 * atten, 'bandpass');
    this.toneDrop(ctx, out, now, base * 1.15, base * 0.65, 0.07, 0.2 * atten, 'sine');
    this.toneDrop(ctx, out, now + 0.03, base * 1.4, base * 0.9, 0.05, 0.16 * atten, 'triangle');
  }

  public playGlassShatter(distance = 0): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const atten = Math.max(0.1, 1 / (1 + distance * 0.04));
    // Initial crystalline burst
    this.noiseBurst(ctx, out, now, 0.18, 5200, 0.9, 0.48 * atten, 'highpass');
    // Cascade of crystalline glass shards chiming!
    const shardFreqs = [2950, 3680, 4420, 5180, 3310, 4890, 6120, 3920, 5600];
    shardFreqs.forEach((f, idx) => {
      const delay = idx * 0.022 + Math.random() * 0.025;
      this.toneDrop(ctx, out, now + delay, f, f * 0.94, 0.11 + Math.random() * 0.08, 0.15 * atten, 'sine');
    });
  }

  public playBouncePad(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    // Pneumatic jet launch upward sweep!
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.28);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    osc.connect(lp);
    lp.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.36);
    this.noiseBurst(ctx, out, now, 0.28, 2200, 0.9, 0.35, 'bandpass');
  }

  public playHeadStomp(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    // Heavy boot impact crunch + stomp triumph chime
    this.toneDrop(ctx, out, now, 185, 34, 0.22, 0.72, 'sawtooth');
    this.noiseBurst(ctx, out, now, 0.14, 900, 0.9, 0.48, 'lowpass');
    this.toneDrop(ctx, out, now + 0.08, 880, 1320, 0.16, 0.28, 'triangle');
  }

  public playGrenadeBounce(distance = 0): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const atten = Math.max(0.08, 1 / (1 + distance * 0.06));
    const now = ctx.currentTime;
    this.toneDrop(ctx, out, now, 1450, 820, 0.055, 0.25 * atten, 'triangle');
  }

  public playExplosion(distance = 0, isC4 = false): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const atten = Math.max(0.14, 1 / (1 + distance * 0.025));
    const dur = isC4 ? 1.25 : 0.75;
    const now = ctx.currentTime;
    this.toneDrop(ctx, out, now, isC4 ? 120 : 140, 22, dur * 0.85, 0.9 * atten, 'sawtooth');
    this.noiseBurst(ctx, out, now, dur, isC4 ? 520 : 720, 0.5, 0.85 * atten, 'lowpass', true);
    this.noiseBurst(ctx, out, now, 0.12, 2400, 0.7, 0.45 * atten, 'bandpass');
  }

  public playFootstep(surface: 'concrete' | 'metal' | 'glass', volume = 0.22): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    if (surface === 'glass') {
      this.toneDrop(ctx, out, now, 2300 + Math.random() * 400, 1400, 0.035, volume * 0.45, 'sine');
      this.noiseBurst(ctx, out, now, 0.03, 4200, 1.5, volume * 0.55, 'highpass');
    } else if (surface === 'metal') {
      this.toneDrop(ctx, out, now, 520 + Math.random() * 90, 240, 0.06, volume * 0.65, 'triangle');
      this.noiseBurst(ctx, out, now, 0.04, 2100, 1.8, volume * 0.5, 'bandpass');
    } else {
      this.toneDrop(ctx, out, now, 130 + Math.random() * 25, 55, 0.05, volume * 0.75, 'sine');
      this.noiseBurst(ctx, out, now, 0.045, 700, 0.9, volume * 0.55, 'lowpass');
    }
  }

  public playReload(stage: 'start' | 'mid' | 'end'): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    if (stage === 'start') {
      this.toneDrop(ctx, out, now, 950, 480, 0.06, 0.22, 'triangle');
      this.noiseBurst(ctx, out, now + 0.02, 0.05, 2200, 1.5, 0.16, 'bandpass');
    } else if (stage === 'mid') {
      this.toneDrop(ctx, out, now, 560, 1280, 0.065, 0.26, 'square');
    } else {
      this.playBoltCycle(false);
    }
  }

  public playC4Beep(urgent = false): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    this.toneDrop(ctx, out, now, urgent ? 3450 : 2800, urgent ? 3450 : 2800, 0.09, 0.34, 'square');
  }

  public playMysteryPickup(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    [523, 659, 784, 1046].forEach((f, i) => {
      this.toneDrop(ctx, out, now + i * 0.055, f, f * 1.02, 0.14, 0.24, 'triangle');
    });
  }

  public playGachaSpin(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    for (let i = 0; i < 8; i++) {
      const t = now + i * 0.095;
      this.toneDrop(ctx, out, t, 520 + i * 80, 380 + i * 50, 0.055, 0.2, 'triangle');
    }
  }

  public playGachaWin(isLegendary: boolean): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const seq = isLegendary ? [523, 659, 784, 988, 1046, 1318] : [440, 554, 659, 880];
    seq.forEach((f, i) => {
      this.toneDrop(ctx, out, now + i * 0.075, f, f, 0.32, isLegendary ? 0.3 : 0.22, 'sawtooth');
    });
  }

  public playUiClick(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    this.toneDrop(ctx, out, ctx.currentTime, 1480, 920, 0.032, 0.15, 'triangle');
  }

  public playRadioSquelch(): void {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    // Walkie-talkie static burst + tactical beep!
    this.noiseBurst(ctx, out, now, 0.085, 2200, 2.2, 0.24, 'bandpass');
    this.toneDrop(ctx, out, now + 0.065, 1950, 1950, 0.06, 0.18, 'sine');
  }

  public announce(enPhrase: string, priority = false): void {
    this.playRadioSquelch();
    if (!this.voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      if (priority) window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(enPhrase);
      utter.lang = 'en-US';
      utter.rate = 1.15;
      utter.pitch = 0.88;
      utter.volume = 0.72;
      window.speechSynthesis.speak(utter);
    } catch {
      // SpeechSynthesis unavailable in headless/restricted environment
    }
  }

  private toneDrop(
    ctx: AudioContext,
    out: GainNode,
    t: number,
    fStart: number,
    fEnd: number,
    dur: number,
    vol: number,
    type: OscillatorType
  ): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, fStart), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), t + dur);
    g.gain.setValueAtTime(Math.max(0.0005, vol), t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.015);
  }

  private noiseBurst(
    ctx: AudioContext,
    out: GainNode,
    t: number,
    dur: number,
    freq: number,
    q: number,
    vol: number,
    filterType: BiquadFilterType,
    usePink = false
  ): void {
    const buf = usePink ? audioEngine.pinkNoiseBuffer : audioEngine.whiteNoiseBuffer;
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.value = freq;
    filt.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.0005, vol), t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(out);
    src.start(t);
    src.stop(t + dur + 0.02);
  }
}

export const sfx = new SfxController();
